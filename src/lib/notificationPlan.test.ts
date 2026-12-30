/**
 * The notification plan: at most one notification per time; several things due at a time merge into one;
 * and every rule (EMIs, evening nudge, waiting spending alerts) lands at the right time.
 */
import {
  MAX_PLANNED,
  PLAN_DAYS,
  PlanLoan,
  PlanPrefs,
  QueuedAlert,
  planNotifications,
} from './notificationPlan';

jest.mock('./money', () => ({ formatMoney: (minor: number) => `₹${(minor / 100).toLocaleString('en-IN')}` }));

const prefs: PlanPrefs = {
  morningEnabled: true,
  morningHour: 9,
  morningMinute: 0,
  eveningEnabled: true,
  eveningHour: 20,
  eveningMinute: 0,
  overspendAlerts: true,
  billAlerts: true,
};

// Saturday 3 October 2026, 7:00 AM: before the Morning time.
const now = new Date(2026, 9, 3, 7, 0);

const plan = (over: Partial<Parameters<typeof planNotifications>[0]> = {}) =>
  planNotifications({ prefs, loans: [], alerts: [], loggedToday: false, now, ...over });

const at = (day: number, hour: number, minute = 0) => new Date(2026, 9, day, hour, minute);
// The planned days only: the one reminder after them (to open the app) is tested on its own.
const withinPlan = (notifications: ReturnType<typeof plan>['notifications']) =>
  notifications.filter((n) => n.at < new Date(2026, 9, 3 + PLAN_DAYS));
const find = (notifications: ReturnType<typeof plan>['notifications'], when: Date) =>
  notifications.find((n) => n.at.getTime() === when.getTime());
const loan = (over: Partial<PlanLoan> = {}): PlanLoan => ({
  id: 'l1',
  counterparty: 'Test Person Bank',
  dueDate: '2026-10-05',
  emiMinor: 1250000,
  ...over,
});
const alert = (over: Partial<QueuedAlert> = {}): QueuedAlert => ({
  id: 'budget:b1:2026-10:over',
  queuedAt: new Date(2026, 9, 3, 12, 0).toISOString(),
  title: 'Food is over budget',
  body: '₹1,050 of ₹1,000 this month.',
  extra: 'Food is over budget (₹1,050 of ₹1,000)',
  route: '/budgets',
  ...over,
});

describe('planNotifications', () => {
  it('merges optional bill and refund reminders into one morning slot', () => {
    const { notifications } = plan({
      prefs: { ...prefs, recurringAlerts: true, refundAlerts: true },
      attention: [
        { id: 'bill', kind: 'bill', label: 'Internet', date: '2026-10-04' },
        { id: 'refund', kind: 'refund', label: 'Shoes', date: '2026-10-03' },
      ],
    });
    const morning = find(notifications, at(3, 9));
    expect(morning?.route).toBe('/recurring');
    expect(morning?.title).toBe('Internet goes out tomorrow');
    expect(morning?.body).toContain('Shoes refund is due today');
    expect(notifications.filter((n) => n.at.getTime() === at(3, 9).getTime())).toHaveLength(1);
    expect(find(notifications, at(6, 9))?.title).toBe('Shoes refund: still waiting?');
  });

  it('keeps optional reminders off unless explicitly enabled, and honours disabled slots', () => {
    const attention = [{ id: 'refund', kind: 'refund' as const, label: 'Shoes', date: '2026-10-03' }];
    expect(find(plan({ attention }).notifications, at(3, 9))).toBeUndefined();
    expect(
      plan({
        attention,
        prefs: { ...prefs, refundAlerts: true, morningEnabled: false, eveningEnabled: false },
      }).notifications
    ).toEqual([]);
    expect(
      find(
        plan({ attention, prefs: { ...prefs, refundAlerts: true, morningEnabled: false } }).notifications,
        at(3, 20)
      )?.route
    ).toBe('/(tabs)/plan');
  });
  it('sends nothing at Morning on a day nothing is due, even with Evening off', () => {
    expect(
      withinPlan(plan({ prefs: { ...prefs, eveningEnabled: false }, loggedToday: true }).notifications)
    ).toEqual([]);
  });

  it('ends the plan with one reminder to open the app, so reminders do not stop silently', () => {
    const { notifications } = plan({ prefs: { ...prefs, eveningEnabled: false }, loggedToday: true });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      id: 'yume-2026-10-17-morning',
      title: 'Open Yume to keep reminders going',
      route: '/(tabs)/plan',
    });
    expect(notifications[0].at).toEqual(at(17, 9));
  });

  it('sets no open-the-app reminder when both times are off', () => {
    expect(plan({ prefs: { ...prefs, morningEnabled: false, eveningEnabled: false } }).notifications).toEqual(
      []
    );
  });

  it('uses the next morning after the configured time has passed', () => {
    const { notifications } = plan({
      prefs: { ...prefs, eveningEnabled: false, morningHour: 10 },
      now: at(3, 10),
      loans: [loan({ dueDate: '2026-10-04' })],
    });
    expect(notifications[0].at).toEqual(at(4, 10));
    expect(notifications.every((n) => n.at > at(3, 10))).toBe(true);
  });
  it('nudges at the Evening time each day for two weeks', () => {
    const notifications = plan().notifications.filter((n) => n.id.endsWith('-evening'));
    expect(notifications).toHaveLength(PLAN_DAYS);
    expect(notifications[0]).toMatchObject({
      id: 'yume-2026-10-03-evening',
      title: 'Anything from today missing?', // Saturday
      body: 'Add it now, not from memory at month end.',
      route: '/add-transaction',
    });
    // Not the same words every night.
    expect(new Set(notifications.map((n) => n.title)).size).toBe(7);
    expect(notifications[0].at).toEqual(at(3, 20));
    expect(notifications[PLAN_DAYS - 1].id).toBe('yume-2026-10-16-evening');
  });

  it('never puts two notifications at the same time, whatever is due', () => {
    const { notifications } = plan({
      loans: [
        loan(),
        loan({ id: 'l2', counterparty: 'Ravi', dueDate: '2026-10-05' }),
        loan({ id: 'l3', dueDate: '2026-10-08' }),
      ],
      alerts: [alert(), alert({ id: 'spike:Food:2026-10' })],
    });
    const times = notifications.map((n) => n.at.getTime());
    expect(new Set(times).size).toBe(times.length);
    expect(new Set(notifications.map((n) => n.id)).size).toBe(notifications.length);
    for (const n of notifications) expect(n.id).toMatch(/^yume-\d{4}-\d{2}-\d{2}-(morning|evening)$/);
  });

  it('keeps the Morning and Evening times apart even at their extremes', () => {
    const { notifications } = plan({
      prefs: { ...prefs, morningHour: 23, morningMinute: 0, eveningHour: 4, eveningMinute: 0 },
      loans: [loan({ dueDate: '2026-10-04' })],
    });
    // Out-of-range times are pulled back into their own ranges (11:30 AM and 4:00 PM at the most/least).
    const day = notifications.filter((n) => n.at.getDate() === 4);
    expect(day.map((n) => [n.at.getHours(), n.at.getMinutes()])).toEqual([
      [11, 30],
      [16, 0],
    ]);
  });

  describe('EMIs', () => {
    it('go out on the due day at the Morning time', () => {
      const { notifications } = plan({ loans: [loan()] });
      const emi = find(notifications, at(5, 9));
      expect(emi).toMatchObject({
        id: 'yume-2026-10-05-morning',
        title: 'Test Person Bank EMI ₹12,500 is due today',
        route: '/loans',
      });
      expect(emi?.body).toBe('Paid on time, it stays off your late list.');
    });

    it('several due the same day make one notification', () => {
      const { notifications } = plan({
        loans: [loan(), loan({ id: 'l2', counterparty: 'Ravi', emiMinor: 500000 })],
      });
      expect(find(notifications, at(5, 9))).toMatchObject({
        title: '2 EMIs due today: ₹17,500',
        body: 'Test Person Bank · ₹12,500\nRavi · ₹5,000',
      });
    });

    it('use the Evening time when the Morning is off', () => {
      const { notifications } = plan({ prefs: { ...prefs, morningEnabled: false }, loans: [loan()] });
      expect(find(notifications, at(5, 9))).toBeUndefined();
      expect(find(notifications, at(5, 20))).toMatchObject({
        title: 'Test Person Bank EMI ₹12,500 is due today',
        route: '/loans',
      });
    });

    it('go out at the next time still ahead when due today', () => {
      const lateNow = new Date(2026, 9, 3, 10, 0);
      const { notifications } = plan({ now: lateNow, loans: [loan({ dueDate: '2026-10-03' })] });
      expect(find(notifications, at(3, 20))).toMatchObject({
        title: 'Test Person Bank EMI ₹12,500 is due today',
      });
    });

    it('are skipped when already overdue, or when bill alerts are off', () => {
      const dueToday = (input: Parameters<typeof plan>[0]) =>
        plan(input).notifications.some((n) => n.title.endsWith('is due today'));
      expect(dueToday({ loans: [loan({ dueDate: '2026-10-01' })] })).toBe(false);
      expect(dueToday({ prefs: { ...prefs, billAlerts: false }, loans: [loan()] })).toBe(false);
    });

    it('once missed, are reminded of each morning until a week after the due day', () => {
      // Due Thursday 1 October; today is Saturday the 3rd.
      const { notifications } = plan({ loans: [loan({ dueDate: '2026-10-01' })] });
      const overdue = notifications.filter((n) => n.title.endsWith('late'));
      expect(overdue.map((n) => n.at)).toEqual([3, 4, 5, 6, 7, 8].map((d) => at(d, 9)));
      expect(overdue[0].title).toBe('Test Person Bank EMI is 2 days late');
      expect(overdue[1].title).toBe('Test Person Bank EMI is 3 days late');
      expect(overdue[0].body).toMatch(/^₹12,500, was due /);
      expect(overdue[0].route).toBe('/loans');
    });

    it('are not reminded of as overdue when bill alerts are off, or long after', () => {
      const late = (input: Parameters<typeof plan>[0]) =>
        plan(input).notifications.some((n) => n.title.endsWith('late'));
      expect(late({ prefs: { ...prefs, billAlerts: false }, loans: [loan({ dueDate: '2026-10-01' })] })).toBe(
        false
      );
      expect(late({ loans: [loan({ dueDate: '2026-09-01' })] })).toBe(false);
    });

    it('are reminded of even beyond the two-week window', () => {
      const { notifications } = plan({ loans: [loan({ dueDate: '2026-11-20' })] });
      expect(find(notifications, new Date(2026, 10, 20, 9))).toMatchObject({
        title: 'Test Person Bank EMI ₹12,500 is due today',
      });
    });

    it('lead a merged notification, with the evening nudge as a line under it', () => {
      const { notifications } = plan({ prefs: { ...prefs, morningEnabled: false }, loans: [loan()] });
      expect(find(notifications, at(5, 20))).toMatchObject({
        title: 'Test Person Bank EMI ₹12,500 is due today',
        body: 'Paid on time, it stays off your late list.\nLog today before you forget',
        route: '/loans',
      });
    });
  });

  describe('away from the app for weeks', () => {
    it('reminds the day before an EMI too', () => {
      const { notifications } = plan({
        loans: [loan(), loan({ id: 'l2', counterparty: 'Ravi', emiMinor: 500000 })],
      });
      expect(find(notifications, at(4, 9))).toMatchObject({
        title: '2 EMIs due tomorrow: ₹17,500',
        route: '/loans',
      });
      const one = find(plan({ loans: [loan()] }).notifications, at(4, 9));
      expect(one?.title).toBe('Test Person Bank EMI ₹12,500 is due tomorrow');
      expect(one?.payLoanId).toBe('l1');
    });

    it('names every missed EMI while the latest is chased, not only that one', () => {
      const { notifications } = plan({
        loans: [
          loan({ dueDate: '2026-08-01' }),
          loan({ dueDate: '2026-09-01' }),
          loan({ dueDate: '2026-10-01' }),
        ],
      });
      const late = find(notifications, at(3, 9));
      expect(late?.title).toBe('3 EMIs are late: ₹37,500');
      expect(late?.body.split('\n')).toHaveLength(3);
      expect(late?.payLoanId).toBe('l1');
    });

    it('plans later EMIs, bills and SIPs up to 90 days ahead while the daily nudge stays at two weeks', () => {
      const { notifications } = plan({
        prefs: { ...prefs, recurringAlerts: true },
        loans: ['2026-10-20', '2026-11-20', '2026-12-20'].map((dueDate) => loan({ dueDate })),
        attention: [
          { kind: 'bill', id: 'sip', label: 'SIP · Nifty fund', date: '2026-12-05', transfer: true },
          { kind: 'bill', id: 'far', label: 'Rent', date: '2027-02-05' },
        ],
      });
      const titles = notifications.map((n) => n.title);
      expect(titles.filter((t) => t.endsWith('is due today'))).toHaveLength(3);
      expect(titles.filter((t) => t.endsWith('is due tomorrow'))).toHaveLength(3);
      expect(find(notifications, new Date(2026, 11, 4, 9))?.title).toBe(
        'SIP · Nifty fund is set for tomorrow'
      );
      expect(titles).not.toContain('Rent goes out tomorrow');
      expect(notifications.filter((n) => n.id.endsWith('-evening'))).toHaveLength(PLAN_DAYS);
      // Past the two weeks a late EMI is chased once, not every day of its week.
      const december = notifications.filter((n) => n.at >= new Date(2026, 11, 21));
      expect(december.map((n) => n.at)).toEqual([new Date(2026, 11, 23, 9)]);
    });

    it('sets a limited number, keeping the soonest', () => {
      const daily = Array.from({ length: 89 }, (_, i) => ({
        kind: 'bill' as const,
        id: `b${i}`,
        label: 'Bill',
        date: new Date(Date.UTC(2026, 9, 4 + i)).toISOString().slice(0, 10),
      }));
      const { notifications } = plan({ prefs: { ...prefs, recurringAlerts: true }, attention: daily });
      expect(notifications).toHaveLength(MAX_PLANNED);
      // 14 days with both times, then the soonest of the rest.
      expect(notifications[MAX_PLANNED - 1].at).toEqual(new Date(2026, 9, 3 + MAX_PLANNED - 14 - 1, 9));
    });
  });

  describe('card bills', () => {
    const bill = (over = {}) => ({
      kind: 'card' as const,
      id: 'c1',
      label: 'HDFC Card',
      date: '2026-10-08',
      amountMinor: 1500000,
      ...over,
    });
    const bills = (input: Parameters<typeof plan>[0]) =>
      plan(input).notifications.filter((n) => n.title.startsWith('HDFC Card'));

    it('remind three days before, on the day, and while late until paid', () => {
      const found = bills({ attention: [bill()] });
      expect(found.map((n) => [n.title, n.at])).toEqual([
        ['HDFC Card bill ₹15,000 is due in 3 days', at(5, 9)],
        ['HDFC Card bill ₹15,000 is due today', at(8, 9)],
        ['HDFC Card bill is 1 day late', at(9, 9)],
        ['HDFC Card bill is 3 days late', at(11, 9)],
        ['HDFC Card bill is 7 days late', at(15, 9)],
      ]);
      // Paying it takes the bill off the list, and the plan is worked out again.
      expect(bills({ attention: [] })).toEqual([]);
      expect(bills({ prefs: { ...prefs, billAlerts: false }, attention: [bill()] })).toEqual([]);
    });

    it('name no amount and are never called late before their statement has come', () => {
      const found = bills({ attention: [bill({ date: '2026-12-08', amountMinor: undefined })] });
      expect(found.map((n) => n.title)).toEqual([
        'HDFC Card bill is due in 3 days',
        'HDFC Card bill is due today',
      ]);
    });

    it('leave the card and amount out with app lock on', () => {
      const text = plan({ attention: [bill()], hideDetails: true })
        .notifications.map((n) => n.title + n.body)
        .join();
      expect(text).toContain('A card bill needs a look');
      expect(text).not.toMatch(/HDFC|₹/);
    });
  });

  describe('entries to record ("Confirm first")', () => {
    const rent = (date: string, over = {}) => ({
      kind: 'record' as const,
      id: 'rent',
      label: 'Rent',
      date,
      amountMinor: 2000000,
      ...over,
    });
    const rentOnly = (input: Parameters<typeof plan>[0]) =>
      plan(input).notifications.filter((n) => n.title.startsWith('Rent') || n.title.startsWith('Pay'));

    it('remind on the due day and three days after, with payments due on and scheduled heads-ups off', () => {
      const found = rentOnly({ attention: [rent('2026-10-05')] });
      expect(found.map((n) => n.at)).toEqual([5, 6, 7, 8].map((d) => at(d, 9)));
      expect(found[0]).toMatchObject({ title: 'Rent ₹20,000 is due today', route: '/recurring' });
      expect(found[1].title).toBe('Rent is still to be recorded');
      expect(found[1].body).toMatch(/^₹20,000, was due .*Recording or skipping it stops these reminders\.$/);
      expect(rentOnly({ prefs: { ...prefs, billAlerts: false }, attention: [rent('2026-10-05')] })).toEqual(
        []
      );
    });

    it('say pay arrives rather than goes out', () => {
      const pay = rent('2026-10-05', { id: 'pay', label: 'Pay', income: true });
      expect(rentOnly({ attention: [pay] })[0]).toMatchObject({
        title: 'Pay ₹20,000 should arrive today',
        body: 'Record it in Yume once it lands.',
      });
    });

    it('start again when the next month comes due, whatever happened to the one before', () => {
      // September's was never answered; October's is due on the 5th.
      const found = rentOnly({ attention: [rent('2026-09-05'), rent('2026-10-05'), rent('2026-11-05')] });
      expect(found.map((n) => n.at)).toEqual([
        ...[5, 6, 7, 8].map((d) => at(d, 9)),
        new Date(2026, 10, 5, 9),
        new Date(2026, 10, 8, 9),
      ]);
      expect(found[0].body).toContain('1 earlier one still waiting.');
      expect(found[1].title).toBe('Rent: 2 are still to be recorded');
    });

    it('are not said twice in one day after a rebuild, nor named with app lock on', () => {
      const attention = [rent('2026-10-03')];
      const morning = find(plan({ attention }).notifications, at(3, 9))!;
      const previouslyScheduled = morning.reminderKeys.map((key) => ({ key, at: morning.at.toISOString() }));
      const later = plan({ attention, previouslyScheduled, now: at(3, 10) });
      expect(find(later.notifications, at(3, 20))?.title).toBe('Anything from today missing?');
      const locked = find(plan({ attention, hideDetails: true }).notifications, at(3, 9));
      expect(locked?.title).toBe('A scheduled entry needs a look');
      expect(`${locked?.title}${locked?.body}`).not.toMatch(/Rent|₹/);
    });
  });

  describe('the evening nudge', () => {
    it('skips today when something is already logged, but not the days after', () => {
      const { notifications } = plan({ loggedToday: true });
      expect(find(notifications, at(3, 20))).toBeUndefined();
      expect(find(notifications, at(4, 20))).toBeDefined();
    });

    it('leaves a quiet day quiet when Evening is off', () => {
      expect(withinPlan(plan({ prefs: { ...prefs, eveningEnabled: false } }).notifications)).toEqual([]);
    });

    it('moves to the chosen Evening time', () => {
      const { notifications } = plan({ prefs: { ...prefs, eveningHour: 21, eveningMinute: 30 } });
      expect(notifications.find((n) => n.id.endsWith('-evening'))?.at).toEqual(at(3, 21, 30));
    });

    it('skips today once its time has passed', () => {
      const { notifications } = plan({ now: new Date(2026, 9, 3, 21, 0) });
      expect(notifications.find((n) => n.id.endsWith('-evening'))?.id).toBe('yume-2026-10-04-evening');
    });
  });

  describe('spending alerts', () => {
    it('wait for the next time after they came up', () => {
      const { notifications, waitingAlerts } = plan({ alerts: [alert()] });
      expect(waitingAlerts).toEqual([expect.objectContaining({ scheduledFor: at(3, 20).toISOString() })]);
      expect(find(notifications, at(3, 20))).toMatchObject({
        title: 'Food is over budget',
        body: '₹1,050 of ₹1,000 this month.\nAnything from today missing?',
        route: '/budgets',
      });
    });

    it('queued in the early morning go out at that morning’s time', () => {
      const { notifications } = plan({
        alerts: [alert({ queuedAt: new Date(2026, 9, 3, 6, 0).toISOString() })],
      });
      expect(find(notifications, at(3, 9))).toMatchObject({ title: 'Food is over budget' });
    });

    it('lead over the evening nudge and merge several into one', () => {
      const { notifications } = plan({
        now: new Date(2026, 9, 5, 7, 0),
        alerts: [
          alert({ queuedAt: new Date(2026, 9, 5, 6, 0).toISOString() }),
          alert({
            id: 'spike:Dining:2026-10',
            queuedAt: new Date(2026, 9, 5, 6, 30).toISOString(),
            title: 'Dining is up 40%',
            body: 'Compared with last month.',
            extra: 'Dining is up 40% on last month',
            route: '/reports',
          }),
        ],
      });
      const morning = find(notifications, new Date(2026, 9, 5, 9));
      expect(morning?.title).toBe('Food is over budget');
      expect(morning?.body).toBe('₹1,050 of ₹1,000 this month.\nDining is up 40% on last month');
    });

    it('consume an accepted alert once its slot has passed', () => {
      const old = alert({ queuedAt: at(2, 12).toISOString(), scheduledFor: at(2, 20).toISOString() });
      const { notifications, waitingAlerts } = plan({ alerts: [old] });
      expect(waitingAlerts).toEqual([]);
      expect(notifications.map((n) => n.title)).not.toContain('Food is over budget');
    });

    it('retries an unscheduled alert at the next slot after permission or scheduling recovers', () => {
      const old = alert({ queuedAt: at(2, 12).toISOString() });
      const { notifications, waitingAlerts } = plan({ alerts: [old] });
      expect(find(notifications, at(3, 9))?.title).toBe('Food is over budget');
      expect(waitingAlerts[0].scheduledFor).toBe(at(3, 9).toISOString());
    });

    it('removes future acceptance when both slots are disabled so the alert can retry on re-enable', () => {
      const pending = alert({ scheduledFor: at(3, 20).toISOString() });
      const off = plan({
        alerts: [pending],
        prefs: { ...prefs, morningEnabled: false, eveningEnabled: false },
      });
      expect(off.waitingAlerts).toEqual([alert()]);
    });

    it('are dropped as stale after three days when no time was on to send them', () => {
      const off = { ...prefs, morningEnabled: false, eveningEnabled: false };
      const fresh = alert({ queuedAt: new Date(2026, 9, 2, 12, 0).toISOString() });
      const stale = alert({ id: 'x', queuedAt: new Date(2026, 8, 28, 12, 0).toISOString() });
      expect(plan({ prefs: off, alerts: [fresh, stale] }).waitingAlerts).toEqual([fresh]);
    });

    it('does not schedule a retry beyond the original three-day expiry', () => {
      const nearlyExpired = alert({ queuedAt: new Date(2026, 8, 30, 8).toISOString() });
      const result = plan({ alerts: [nearlyExpired] });
      expect(result.waitingAlerts).toEqual([]);
      expect(find(result.notifications, at(3, 9))).toBeUndefined();
    });

    it('are not sent when spending alerts are off', () => {
      const { notifications, waitingAlerts } = plan({
        prefs: { ...prefs, overspendAlerts: false },
        alerts: [alert()],
      });
      expect(waitingAlerts).toEqual([]);
      expect(notifications.map((n) => n.title)).not.toContain('Food is over budget');
    });

    it('ignore an alert with an unreadable time', () => {
      expect(plan({ alerts: [alert({ queuedAt: 'not a date' })] }).waitingAlerts).toEqual([]);
    });
  });

  it('does not repeat elapsed EMI, bill or refund topics at Evening after a rebuild', () => {
    const input = {
      prefs: { ...prefs, recurringAlerts: true, refundAlerts: true },
      now: at(5, 7),
      loans: [loan()],
      attention: [
        { kind: 'bill' as const, id: 'internet', label: 'Internet', date: '2026-10-06' },
        { kind: 'refund' as const, id: 'refund', label: 'Shoes', date: '2026-10-05' },
      ],
    };
    const morning = find(plan(input).notifications, at(5, 9))!;
    const previouslyScheduled = morning.reminderKeys.map((key) => ({ key, at: morning.at.toISOString() }));
    const after = plan({ ...input, now: at(5, 10), previouslyScheduled });
    expect(find(after.notifications, at(5, 20))?.title).toBe('Log today before you forget');
    expect(find(after.notifications, at(6, 9))?.title).toBe('Test Person Bank EMI is 1 day late');
    expect(find(after.notifications, at(8, 9))?.body).toContain('Shoes refund is still pending');
  });

  it('replans delayed requests still pending in Android instead of treating their passed time as consumed', () => {
    const delayed = alert({
      queuedAt: at(3, 6).toISOString(),
      scheduledFor: at(3, 9).toISOString(),
      scheduledNotificationId: 'yume-2026-10-03-morning',
    });
    const result = plan({
      now: at(3, 10),
      loans: [loan({ dueDate: '2026-10-03' })],
      alerts: [delayed],
      previouslyScheduled: [
        { key: '2026-10-03:emi:l1', at: at(3, 9).toISOString(), notificationId: 'yume-2026-10-03-morning' },
      ],
      pendingNotificationIds: ['yume-2026-10-03-morning'],
    });
    expect(find(result.notifications, at(3, 20))?.body).toContain('Food is over budget');
    expect(find(result.notifications, at(3, 20))?.title).toBe('Test Person Bank EMI ₹12,500 is due today');
    expect(result.waitingAlerts[0]).toMatchObject({
      scheduledFor: at(3, 20).toISOString(),
      scheduledNotificationId: 'yume-2026-10-03-evening',
    });
  });
});

it('plans private wishlist reminders even past the daily horizon, respecting disabled slots and delivery', () => {
  const attention = [
    { kind: 'wish' as const, id: 'wishlist', label: 'Laptop', date: '2026-11-20', amountMinor: 90000 },
  ];
  const list = plan({ attention }).notifications;
  const wish = list.find((n) => n.route === '/savings-goals?view=wishlist')!;
  expect(wish.at).toEqual(new Date(2026, 10, 20, 9));
  expect(wish.title + ' ' + wish.body).not.toMatch(/Laptop|900/);
  expect(
    plan({ attention, prefs: { ...prefs, morningEnabled: false, eveningEnabled: false } }).notifications
  ).toHaveLength(0);
  const previouslyScheduled = wish.reminderKeys.map((key) => ({ key, at: wish.at.toISOString() }));
  expect(
    plan({ attention, previouslyScheduled, now: new Date(2026, 10, 20, 10) }).notifications.some(
      (n) => n.route === wish.route
    )
  ).toBe(false);
});

describe('the 90 days', () => {
  const daysFrom = (n: number) => {
    const d = new Date(Date.UTC(2026, 9, 3 + n));
    return d.toISOString().slice(0, 10);
  };

  it('are not used up by an entry to record every day: far-off EMIs still go out', () => {
    const daily = Array.from({ length: 91 }, (_, i) => ({
      kind: 'record' as const,
      id: 'milk',
      label: 'Milk',
      date: daysFrom(i),
      amountMinor: 6000,
    }));
    const { notifications } = plan({ attention: daily, loans: [loan({ dueDate: daysFrom(88) })] });
    expect(notifications.length).toBeLessThan(MAX_PLANNED);
    expect(notifications.at(-1)?.title).toBe('Test Person Bank EMI ₹12,500 is due today');
  });

  it('keep every run of a monthly entry, month ends included', () => {
    const attention = ['2026-10-31', '2026-11-30', '2026-12-31'].map((date) => ({
      kind: 'record' as const,
      id: 'rent',
      label: 'Rent',
      date,
    }));
    const due = plan({ attention }).notifications.filter((n) => n.title === 'Rent is due today');
    expect(due.map((n) => [n.at.getMonth(), n.at.getDate()])).toEqual([
      [9, 31],
      [10, 30],
      [11, 31],
    ]);
  });
});

it('still reminds of a card bill whose minimum was paid, but never calls it late', () => {
  const bill = { kind: 'card' as const, id: 'c', label: 'HDFC Card', date: '2026-10-05', amountMinor: 100 };
  const titles = (neverLate: boolean) =>
    plan({ attention: [{ ...bill, neverLate }] })
      .notifications.map((n) => n.title)
      .filter((t) => t.startsWith('HDFC'));
  expect(titles(true)).toEqual(['HDFC Card bill ₹1 is due today']);
  expect(titles(false)).toHaveLength(4);
});

it('sends nothing about payments due with that topic off, whatever is unpaid', () => {
  const { notifications } = plan({
    prefs: { ...prefs, billAlerts: false, eveningEnabled: false },
    loans: [loan(), loan({ id: 'l2', dueDate: '2026-10-01' })],
    attention: [
      { kind: 'card', id: 'c', label: 'Card', date: '2026-10-05', amountMinor: 100 },
      { kind: 'record', id: 'r', label: 'Rent', date: '2026-10-03', amountMinor: 100 },
    ],
  });
  expect(withinPlan(notifications)).toEqual([]);
});

it('says only that something is due with app lock on, for each new kind of reminder', () => {
  const { notifications } = plan({
    hideDetails: true,
    prefs: { ...prefs, recurringAlerts: true },
    loans: [loan({ dueDate: '2026-10-04' }), loan({ id: 'l2', dueDate: '2026-10-01' })],
    attention: [
      { kind: 'bill', id: 's', label: 'SIP · Fund', date: '2026-10-04', amountMinor: 100, transfer: true },
      { kind: 'card', id: 'c', label: 'HDFC Card', date: '2026-10-06', amountMinor: 100 },
    ],
  });
  const text = notifications.map((n) => `${n.title} ${n.body}`).join();
  expect(text).toContain('A transfer is set for tomorrow');
  expect(text).toContain('A card bill needs a look');
  expect(text).not.toMatch(/Test Person|Fund|HDFC|₹/);
});
