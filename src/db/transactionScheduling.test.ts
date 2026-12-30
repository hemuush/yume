import { toLocalIsoDate } from '@/lib/date';
import { checkOverspendForNewTransaction } from './transactions';
import { rebuildNotifications } from '@/lib/notifications';

jest.mock('@/lib/notifications', () => ({ rebuildNotifications: jest.fn() }));
jest.mock('./settings', () => ({ getNotificationPrefs: async () => ({ overspendAlerts: false }) }));
jest.mock('./client', () => ({}));

it.each(['expense', 'income'] as const)(
  'finishes a committed %s while scheduling is pending',
  async (type) => {
    let finish!: (value: boolean) => void;
    jest
      .mocked(rebuildNotifications)
      .mockClear()
      .mockReturnValueOnce(
        new Promise<boolean>((resolve) => {
          finish = resolve;
        })
      );
    const saved = checkOverspendForNewTransaction({
      type,
      accountId: 'a',
      categoryId: 'c',
      amountMinor: 100,
      date: toLocalIsoDate(new Date()),
    });
    try {
      const outcome = await Promise.race([
        saved.then(() => 'saved'),
        new Promise((resolve) => setTimeout(() => resolve('waiting'), 0)),
      ]);
      expect(rebuildNotifications).toHaveBeenCalledTimes(1);
      expect(outcome).toBe('saved');
    } finally {
      finish(true);
    }
  }
);

it('works the reminders out again for a card bill paid on an earlier day, not for an old expense', async () => {
  jest.mocked(rebuildNotifications).mockClear();
  const base = { accountId: 'a', amountMinor: 100, date: '2020-01-05' };
  await checkOverspendForNewTransaction({ ...base, type: 'transfer', toAccountId: 'card' });
  expect(rebuildNotifications).toHaveBeenCalledTimes(1);
  await checkOverspendForNewTransaction({ ...base, type: 'expense', categoryId: 'c' });
  expect(rebuildNotifications).toHaveBeenCalledTimes(1);
});
