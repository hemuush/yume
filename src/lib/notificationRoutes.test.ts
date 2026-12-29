import { Platform } from 'react-native';
/**
 * Notification taps: each carries the screen to open, and only routes on the fixed list are honoured.
 * The cold-start response is cleared once read, so it can't reopen that screen on every later launch.
 */
import * as Notifications from 'expo-notifications';
import {
  getNotificationDeliveryStatus,
  requestNotificationPermission,
  sendTestNotification,
  notificationRoute,
  rebuildNotifications,
  rebuildFailed,
  subscribeToNotificationTaps,
  NOTIFICATION_ROUTES,
} from './notifications';
import {
  getAlertQueue,
  getNotificationPrefs,
  setAlertQueue,
  getScheduledReminders,
  setScheduledReminders,
} from '@/db/settings';
import { hasLoggedOn, listLoansDue, listReminderAttention } from '@/db/notificationData';
import { addDaysToIsoDate, toLocalIsoDate } from './date';
import { rebuildIsStale } from './rebuildState';
import { logCopy } from './notificationCopy';

jest.mock('@/db/settings', () => ({
  getHideSensitiveAmounts: jest.fn(async () => false),
  getAppLockEnabled: async () => false,
  getCachedCurrency: () => 'INR',
  getNotificationPrefs: jest.fn(),
  getScheduledReminders: jest.fn(async () => []),
  setScheduledReminders: jest.fn(),
  setNotificationPermissionAsked: jest.fn(),
  getAlertQueue: jest.fn(),
  setAlertQueue: jest.fn(),
}));
jest.mock('@/db/notificationData', () => ({
  listLoansDue: jest.fn(),
  hasLoggedOn: jest.fn(),
  listReminderAttention: jest.fn(),
  listEntriesToRecord: jest.fn(async () => []),
  listCardBillsDue: jest.fn(async () => []),
}));

const N = Notifications as jest.Mocked<typeof Notifications>;
const foregroundHandler = N.setNotificationHandler.mock.calls[0][0]!;
it('permits foreground notification presentation without suppressing Android alerts', async () => {
  expect(await foregroundHandler.handleNotification({} as Notifications.Notification)).toMatchObject({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
  });
});
const response = (data: Record<string, unknown> | undefined, identifier?: string) =>
  ({
    notification: { request: { identifier, content: { data } } },
  }) as unknown as Notifications.NotificationResponse;

describe('notificationRoute', () => {
  it('returns a known route from the payload', () => {
    for (const route of NOTIFICATION_ROUTES) expect(notificationRoute(response({ url: route }))).toBe(route);
  });

  it('opens the payment of the one loan an EMI reminder is about', () => {
    expect(notificationRoute(response({ url: '/loans', loanId: 'l1' }))).toBe('/loans?pay=l1');
    // A loan id means nothing on another screen.
    expect(notificationRoute(response({ url: '/backup', loanId: 'l1' }))).toBeNull();
  });

  it('ignores anything not on the fixed list', () => {
    expect(notificationRoute(response({ url: '/backup' }))).toBeNull();
    expect(notificationRoute(response({ url: 'https://example.com' }))).toBeNull();
    expect(notificationRoute(response({ url: 42 }))).toBeNull();
    expect(notificationRoute(response(undefined))).toBeNull();
    expect(notificationRoute(null)).toBeNull();
  });
});

describe('subscribeToNotificationTaps', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    N.addNotificationResponseReceivedListener.mockReturnValue({ remove: jest.fn() } as any);
    N.clearLastNotificationResponse.mockReturnValue(undefined as any);
  });

  it('opens the route of the notification that launched the app, and clears it', async () => {
    N.getLastNotificationResponse.mockReturnValue(response({ url: '/add-transaction' }));
    const onRoute = jest.fn();
    subscribeToNotificationTaps(onRoute);
    await new Promise((r) => setImmediate(r));
    expect(onRoute).toHaveBeenCalledWith('/add-transaction');
    expect(N.clearLastNotificationResponse).toHaveBeenCalled();
  });

  it('does nothing on a normal launch', async () => {
    N.getLastNotificationResponse.mockReturnValue(null);
    const onRoute = jest.fn();
    subscribeToNotificationTaps(onRoute);
    await new Promise((r) => setImmediate(r));
    expect(onRoute).not.toHaveBeenCalled();
    expect(N.clearLastNotificationResponse).not.toHaveBeenCalled();
  });

  it('routes a tap while the app is running, and stops after unsubscribing', async () => {
    N.getLastNotificationResponse.mockReturnValue(null);
    const remove = jest.fn();
    N.addNotificationResponseReceivedListener.mockReturnValue({ remove } as any);
    const onRoute = jest.fn();
    const unsubscribe = subscribeToNotificationTaps(onRoute);
    const listener = N.addNotificationResponseReceivedListener.mock.calls[0][0];

    listener(response({ url: '/loans' }));
    expect(onRoute).toHaveBeenCalledWith('/loans');

    unsubscribe();
    expect(remove).toHaveBeenCalled();
    listener(response({ url: '/reports' }));
    expect(onRoute).toHaveBeenCalledTimes(1);
  });
});

describe('rebuildNotifications', () => {
  const prefs = {
    morningEnabled: true,
    morningHour: 9,
    morningMinute: 0,
    eveningEnabled: true,
    eveningHour: 20,
    eveningMinute: 0,
    overspendAlerts: true,
    billAlerts: true,
    suuCheckins: true,
  };
  const scheduled = (identifier: string) => ({ identifier }) as Notifications.NotificationRequest;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getNotificationPrefs).mockResolvedValue(prefs);
    jest.mocked(getAlertQueue).mockResolvedValue([]);
    jest.mocked(setAlertQueue).mockResolvedValue(undefined);
    jest.mocked(getScheduledReminders).mockResolvedValue([]);
    jest.mocked(setScheduledReminders).mockResolvedValue(undefined);
    jest.mocked(listLoansDue).mockResolvedValue([]);
    jest.mocked(hasLoggedOn).mockResolvedValue(false);
    jest.mocked(listReminderAttention).mockResolvedValue([]);
    N.getAllScheduledNotificationsAsync.mockResolvedValue([]);
    N.cancelScheduledNotificationAsync.mockResolvedValue(undefined as any);
    N.setNotificationChannelAsync.mockResolvedValue(null as any);
    N.scheduleNotificationAsync.mockResolvedValue('id');
    N.getPermissionsAsync.mockResolvedValue({ granted: true } as any);
  });

  it.each([
    ['still due', 10, false, true, false, true],
    ['already logged', 10, true, true, false, false],
    ['merged with other content', 10, false, true, true, false],
    ['turned off', 10, false, false, false, false],
    ['from a previous day', 121, false, true, false, false],
  ] as const)(
    'handles an Android alarm pending past its time when %s',
    async (_, delay, logged, enabled, merged, kept) => {
      const originalOS = Object.getOwnPropertyDescriptor(Platform, 'OS');
      Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
      jest.useFakeTimers();
      try {
        const at = new Date(2026, 9, 3, 22);
        jest.setSystemTime(new Date(at.getTime() + delay * 60_000));
        jest
          .mocked(getNotificationPrefs)
          .mockResolvedValue({ ...prefs, eveningEnabled: enabled, eveningHour: 22 });
        jest.mocked(hasLoggedOn).mockResolvedValue(logged);
        const id = 'yume-2026-10-03-evening';
        const { title, body } = logCopy(at.getDay());
        N.getAllScheduledNotificationsAsync.mockResolvedValue([
          {
            identifier: id,
            content: {
              title,
              body: merged ? `${body}\nObsolete details` : body,
              data: { url: '/add-transaction' },
            },
            trigger: { type: 'date', channelId: 'default', value: at.getTime() },
          } as unknown as Notifications.NotificationRequest,
        ]);
        expect(await rebuildNotifications()).toBe(true);
        expect(N.cancelScheduledNotificationAsync.mock.calls.some(([value]) => value === id)).toBe(!kept);
        expect(N.scheduleNotificationAsync.mock.calls.some(([request]) => request.identifier === id)).toBe(
          false
        );
      } finally {
        if (originalOS) Object.defineProperty(Platform, 'OS', originalOS);
        jest.useRealTimers();
      }
    }
  );

  it('schedules morning check-ins and evening nudges on the Yume reminders channel', async () => {
    expect(await rebuildNotifications()).toBe(true);
    const calls = N.scheduleNotificationAsync.mock.calls.map((c) => c[0]);
    expect(calls.length).toBeGreaterThanOrEqual(13);
    for (const call of calls) {
      expect(call.identifier).toMatch(/^yume-\d{4}-\d{2}-\d{2}-(morning|evening)$/);
      expect(call.content.data).toEqual({
        url: call.identifier?.endsWith('-morning') ? '/(tabs)/plan' : '/add-transaction',
      });
      expect((call.trigger as { channelId?: string }).channelId).toBe('default');
    }
  });

  it('remembers that the latest rebuild failed, so a failure at app start still shows in settings, and clears it when one succeeds', async () => {
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
    N.scheduleNotificationAsync.mockRejectedValue(new Error('blocked'));
    expect(await rebuildNotifications()).toBe(false);
    expect(rebuildFailed()).toBe(true);
    quiet.mockRestore();
    N.scheduleNotificationAsync.mockResolvedValue('id');
    expect(await rebuildNotifications()).toBe(true);
    expect(rebuildFailed()).toBe(false);
  });

  it('is worth rebuilding again only after a failure, a few hours or a new day, not on a quick return to the app', async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date(2026, 9, 3, 9, 0));
      N.scheduleNotificationAsync.mockResolvedValue('id');
      expect(await rebuildNotifications()).toBe(true);
      expect(rebuildIsStale(new Date(2026, 9, 3, 9, 30))).toBe(false);
      expect(rebuildIsStale(new Date(2026, 9, 3, 8, 59))).toBe(true);
      const moved = new Date(2026, 9, 3, 9, 30);
      jest.spyOn(moved, 'getTimezoneOffset').mockReturnValue(moved.getTimezoneOffset() + 60);
      expect(rebuildIsStale(moved)).toBe(true);
      expect(rebuildIsStale(new Date(2026, 9, 3, 16, 0))).toBe(true); // hours later
      expect(rebuildIsStale(new Date(2026, 9, 4, 0, 5))).toBe(true); // a new day, though barely any time has passed
      const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
      N.scheduleNotificationAsync.mockRejectedValue(new Error('blocked'));
      await rebuildNotifications();
      quiet.mockRestore();
      expect(rebuildIsStale(new Date(2026, 9, 3, 9, 1))).toBe(true); // the last one failed
    } finally {
      jest.useRealTimers();
    }
  });

  it('refreshes the logging day when database reads cross midnight', async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date(2026, 9, 3, 23, 59));
      jest.mocked(getNotificationPrefs).mockImplementationOnce(async () => {
        jest.setSystemTime(new Date(2026, 9, 4, 0, 1));
        return prefs;
      });
      expect(await rebuildNotifications()).toBe(true);
      expect(hasLoggedOn).toHaveBeenNthCalledWith(1, '2026-10-03');
      expect(hasLoggedOn).toHaveBeenNthCalledWith(2, '2026-10-04');
    } finally {
      jest.useRealTimers();
    }
  });

  it('never schedules two notifications at the same moment', async () => {
    const tomorrow = addDaysToIsoDate(toLocalIsoDate(new Date()), 1);
    jest
      .mocked(listLoansDue)
      .mockResolvedValue(
        ['l1', 'l2'].map((id) => ({ id, dueDate: tomorrow, counterparty: id, emiMinor: 1000 }))
      );
    expect(await rebuildNotifications()).toBe(true);
    const times = N.scheduleNotificationAsync.mock.calls.map((c) =>
      (c[0].trigger as { date: Date }).date.getTime()
    );
    expect(times.length).toBeGreaterThan(13);
    expect(new Set(times).size).toBe(times.length);
  });
  it('loads enabled attention topics and merges them into the scheduled reminder', async () => {
    jest
      .mocked(getNotificationPrefs)
      .mockResolvedValue({ ...prefs, recurringAlerts: true, refundAlerts: true });
    const today = toLocalIsoDate(new Date());
    jest.mocked(listReminderAttention).mockResolvedValue([
      { kind: 'bill', id: 'internet', label: 'Internet', date: addDaysToIsoDate(today, 2) },
      { kind: 'refund', id: 'shoes', label: 'Shoes', date: addDaysToIsoDate(today, 1) },
    ]);
    expect(await rebuildNotifications()).toBe(true);
    expect(listReminderAttention).toHaveBeenCalledWith(today, true, true);
    expect(
      N.scheduleNotificationAsync.mock.calls.some(
        ([request]) =>
          request.content.title?.includes('Internet') &&
          request.content.body?.includes('Shoes') &&
          request.content.data?.url === '/recurring'
      )
    ).toBe(true);
  });

  it('cancels an existing matching reminder when replacing its potentially stale details fails', async () => {
    await rebuildNotifications();
    const id = N.scheduleNotificationAsync.mock.calls[0][0].identifier!;
    N.getAllScheduledNotificationsAsync.mockResolvedValue([scheduled(id)]);
    N.cancelScheduledNotificationAsync.mockClear();
    N.scheduleNotificationAsync.mockRejectedValueOnce(new Error('temporary scheduling failure'));
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(await rebuildNotifications()).toBe(false);
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith(id);
    error.mockRestore();
  });

  it('schedules replacements before removing obsolete reminders', async () => {
    const order: string[] = [];
    N.getAllScheduledNotificationsAsync.mockResolvedValue([scheduled('yume-old')]);
    N.scheduleNotificationAsync.mockImplementation(async () => {
      order.push('schedule');
      return 'new';
    });
    N.cancelScheduledNotificationAsync.mockImplementation(async () => {
      order.push('cancel');
    });
    expect(await rebuildNotifications()).toBe(true);
    expect(order.at(-1)).toBe('cancel');
    expect(order[0]).toBe('schedule');
  });

  it('replaces only the scheduled notifications Yume owns, old ones included', async () => {
    N.getAllScheduledNotificationsAsync.mockResolvedValue([
      scheduled('yume-daily-reminder'),
      scheduled('yume-loan-due-1'),
      scheduled('yume-snooze-yume-emi'),
      scheduled('yume-2020-01-01-evening'),
      scheduled('somebody-elses'),
    ]);
    await rebuildNotifications();
    const cancelled = N.cancelScheduledNotificationAsync.mock.calls.map((c) => c[0]).sort();
    expect(cancelled).toEqual([
      'yume-2020-01-01-evening',
      'yume-daily-reminder',
      'yume-loan-due-1',
      'yume-snooze-yume-emi',
    ]);
  });

  it('reports that enabled reminders cannot be scheduled without permission', async () => {
    N.getAllScheduledNotificationsAsync.mockResolvedValue([scheduled('yume-private'), scheduled('other')]);
    N.getPermissionsAsync.mockResolvedValue({ granted: false } as any);
    expect(await rebuildNotifications()).toBe(false);
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith('yume-private');
    expect(N.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith('other');
    expect(setAlertQueue).not.toHaveBeenCalled();
  });

  it('keeps the evening plan usable if optional topics fail and replaces their stale payloads', async () => {
    jest.mocked(getNotificationPrefs).mockResolvedValue({ ...prefs, refundAlerts: true });
    jest.mocked(listReminderAttention).mockRejectedValueOnce(new Error('Cannot read optional topics'));
    const stale = 'yume-2020-01-01-morning';
    N.getAllScheduledNotificationsAsync.mockResolvedValue([scheduled(stale)]);
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await rebuildNotifications()).toBe(false);
      expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith(stale);
      expect(
        N.scheduleNotificationAsync.mock.calls.some(
          ([request]) =>
            request.identifier?.endsWith('-evening') && request.content.data?.url === '/add-transaction'
        )
      ).toBe(true);
    } finally {
      quiet.mockRestore();
    }
  });

  it('schedules nothing when both times are off', async () => {
    jest
      .mocked(getNotificationPrefs)
      .mockResolvedValue({ ...prefs, morningEnabled: false, eveningEnabled: false });
    expect(await rebuildNotifications()).toBe(true);
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('reports a failure instead of throwing', async () => {
    const warn = jest.spyOn(console, 'error').mockImplementation(() => {});
    N.scheduleNotificationAsync.mockRejectedValue(new Error('boom'));
    expect(await rebuildNotifications()).toBe(false);
    warn.mockRestore();
  });

  it('reports failed removal rather than claiming stale reminders were replaced', async () => {
    const warn = jest.spyOn(console, 'error').mockImplementation(() => {});
    N.getAllScheduledNotificationsAsync.mockResolvedValue([scheduled('yume-old')]);
    N.cancelScheduledNotificationAsync.mockRejectedValue(new Error('OS cancellation failed'));
    expect(await rebuildNotifications()).toBe(false);
    expect(N.scheduleNotificationAsync).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('runs one rebuild at a time, and calls made before the next one starts share it', async () => {
    const order: string[] = [];
    let started!: () => void;
    const firstStarted = new Promise<void>((resolve) => (started = resolve));
    N.getAllScheduledNotificationsAsync.mockImplementation(async () => {
      order.push('start');
      started();
      await new Promise((r) => setTimeout(r, 10));
      order.push('end');
      return [];
    });
    // Two calls before anything starts: one rebuild serves both.
    const first = rebuildNotifications();
    expect(rebuildNotifications()).toBe(first);
    await firstStarted;
    // A save while it runs needs a fresh read after it; the calls after that wait together for it.
    const second = rebuildNotifications();
    const third = rebuildNotifications();
    expect(third).toBe(second);
    await Promise.all([first, second, third]);
    expect(order).toEqual(['start', 'end', 'start', 'end']);
  });

  it('keeps rejected spending alerts retryable and marks only accepted slots', async () => {
    jest.useFakeTimers();
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      jest.setSystemTime(new Date(2026, 9, 3, 7));
      const alert = {
        id: 'alert',
        queuedAt: new Date(2026, 9, 3, 6).toISOString(),
        title: 'Food alert',
        body: 'Food budget',
        extra: 'Food budget',
        route: '/budgets' as const,
      };
      jest.mocked(getAlertQueue).mockResolvedValue([alert]);
      N.scheduleNotificationAsync.mockRejectedValueOnce(new Error('Scheduling unavailable'));
      expect(await rebuildNotifications()).toBe(false);
      // Its first requested slot passed, but no acceptance was saved, so retry at Evening.
      jest.setSystemTime(new Date(2026, 9, 3, 10));
      N.scheduleNotificationAsync.mockClear();
      expect(await rebuildNotifications()).toBe(true);
      expect(N.scheduleNotificationAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          identifier: 'yume-2026-10-03-evening',
          content: expect.objectContaining({ title: 'Food alert' }),
        })
      );
      expect(setAlertQueue).toHaveBeenLastCalledWith(
        [
          {
            ...alert,
            scheduledFor: new Date(2026, 9, 3, 20).toISOString(),
            scheduledNotificationId: 'yume-2026-10-03-evening',
          },
        ],
        [alert]
      );
    } finally {
      jest.useRealTimers();
      errors.mockRestore();
    }
  });

  it('persists topic acceptance and avoids repeating a morning EMI after a later rebuild', async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date(2026, 9, 3, 7));
      jest
        .mocked(listLoansDue)
        .mockResolvedValue([{ id: 'loan', dueDate: '2026-10-03', counterparty: 'Bank', emiMinor: 1000 }]);
      expect(await rebuildNotifications()).toBe(true);
      const receipts = jest.mocked(setScheduledReminders).mock.calls.at(-1)![0];
      expect(receipts).toContainEqual({
        key: '2026-10-03:emi:loan',
        at: new Date(2026, 9, 3, 9).toISOString(),
        notificationId: 'yume-2026-10-03-morning',
      });
      jest.mocked(getScheduledReminders).mockResolvedValue(receipts);
      jest.setSystemTime(new Date(2026, 9, 3, 10));
      N.scheduleNotificationAsync.mockClear();
      expect(await rebuildNotifications()).toBe(true);
      expect(N.scheduleNotificationAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          identifier: 'yume-2026-10-03-evening',
          content: expect.objectContaining({ title: 'Anything from today missing?' }),
        })
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('moves a delayed pending EMI to the next slot without retaining a false elapsed receipt', async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date(2026, 9, 3, 10));
      jest
        .mocked(listLoansDue)
        .mockResolvedValue([{ id: 'loan', dueDate: '2026-10-03', counterparty: 'Bank', emiMinor: 1000 }]);
      jest.mocked(getScheduledReminders).mockResolvedValue([
        {
          key: '2026-10-03:emi:loan',
          at: new Date(2026, 9, 3, 9).toISOString(),
          notificationId: 'yume-2026-10-03-morning',
        },
      ]);
      N.getAllScheduledNotificationsAsync.mockResolvedValue([scheduled('yume-2026-10-03-morning')]);
      expect(await rebuildNotifications()).toBe(true);
      expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith('yume-2026-10-03-morning');
      const receipts = jest.mocked(setScheduledReminders).mock.calls.at(-1)![0];
      expect(receipts.filter((item) => item.key === '2026-10-03:emi:loan')).toEqual([
        {
          key: '2026-10-03:emi:loan',
          at: new Date(2026, 9, 3, 20).toISOString(),
          notificationId: 'yume-2026-10-03-evening',
        },
      ]);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('notification delivery checks', () => {
  const originalOS = Object.getOwnPropertyDescriptor(Platform, 'OS');
  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    N.setNotificationChannelAsync.mockResolvedValue(null as any);
    N.getPermissionsAsync.mockResolvedValue({ granted: true } as any);
    N.getNotificationChannelAsync.mockResolvedValue({
      importance: Notifications.AndroidImportance.DEFAULT,
    } as any);
    N.getAllScheduledNotificationsAsync.mockResolvedValue([]);
    N.scheduleNotificationAsync.mockResolvedValue('test');
  });
  afterEach(() => {
    if (originalOS) Object.defineProperty(Platform, 'OS', originalOS);
  });
  it('creates the Android channel before asking for notification permission', async () => {
    await requestNotificationPermission();
    expect(N.setNotificationChannelAsync.mock.invocationCallOrder[0]).toBeLessThan(
      N.getPermissionsAsync.mock.invocationCallOrder[0]
    );
  });
  it('distinguishes an enabled app permission from a blocked reminder category', async () => {
    N.getNotificationChannelAsync.mockResolvedValue({
      importance: Notifications.AndroidImportance.NONE,
    } as any);
    expect(await getNotificationDeliveryStatus()).toEqual({
      permitted: true,
      channelBlocked: true,
      scheduledCount: 0,
      morningCount: 0,
      eveningCount: 0,
    });
    await expect(sendTestNotification()).rejects.toThrow('Yume reminders category');
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
  it('counts actual dated reminder requests without counting unrelated or test notifications', async () => {
    N.getAllScheduledNotificationsAsync.mockResolvedValue(
      ['yume-2026-10-13-evening', 'yume-2026-10-14-morning', 'yume-delivery-test', 'other'].map(
        (identifier) => ({ identifier })
      ) as any
    );
    expect((await getNotificationDeliveryStatus()).scheduledCount).toBe(2);
    expect(await getNotificationDeliveryStatus()).toMatchObject({ morningCount: 1, eveningCount: 1 });
  });
  it('sends a test immediately through the real reminder channel without personal amounts', async () => {
    await sendTestNotification();
    expect(N.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: 'yume-delivery-test',
        trigger: { channelId: 'default' },
        content: expect.objectContaining({ title: 'Yume notification test' }),
      })
    );
  });
  it('arms the background delivery test on the reminder channel, one minute ahead', async () => {
    const now = Date.now();
    N.getAllScheduledNotificationsAsync.mockRejectedValueOnce(new Error('Inventory unavailable'));
    await sendTestNotification('scheduled');
    expect(N.getAllScheduledNotificationsAsync).not.toHaveBeenCalled();
    N.getAllScheduledNotificationsAsync.mockReset().mockResolvedValue([]);
    const request = N.scheduleNotificationAsync.mock.calls[0][0];
    expect(request.identifier).toBe('delivery-test-yume');
    expect(request.trigger).toMatchObject({
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      channelId: 'default',
      date: expect.any(Date),
    });
    const at = (request.trigger as { date: Date }).date.getTime();
    expect(at).toBeGreaterThanOrEqual(now + 60_000);
    expect(at).toBeLessThanOrEqual(Date.now() + 60_000);
  });
  it('does not report a test as sent when permission is denied', async () => {
    N.getPermissionsAsync.mockResolvedValue({ granted: false } as any);
    N.requestPermissionsAsync.mockResolvedValue({ granted: false } as any);
    await expect(sendTestNotification()).rejects.toThrow('Allow Yume notifications');
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
  it('reports a blocked channel, cancels stale payloads and prunes only expired alerts', async () => {
    jest.mocked(getNotificationPrefs).mockResolvedValue({
      morningEnabled: true,
      morningHour: 9,
      morningMinute: 0,
      eveningEnabled: true, // the evening nudge is always due, so there is something to send
      eveningHour: 20,
      eveningMinute: 0,
      overspendAlerts: true,
      billAlerts: true,
      suuCheckins: true,
    });
    jest.mocked(getAlertQueue).mockResolvedValue([
      {
        id: 'old',
        queuedAt: '2020-01-01T00:00:00Z',
        title: 'Alert',
        body: 'Alert',
        extra: 'Alert',
        route: '/budgets',
      },
    ]);
    jest.mocked(listLoansDue).mockResolvedValue([]);
    jest.mocked(hasLoggedOn).mockResolvedValue(false);
    N.getNotificationChannelAsync.mockResolvedValue({
      importance: Notifications.AndroidImportance.NONE,
    } as any);
    N.getAllScheduledNotificationsAsync.mockResolvedValue([{ identifier: 'yume-private' }] as any);
    expect(await rebuildNotifications()).toBe(false);
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith('yume-private');
    expect(setAlertQueue).toHaveBeenCalledWith(
      [],
      expect.arrayContaining([expect.objectContaining({ id: 'old' })])
    );
  });
});
