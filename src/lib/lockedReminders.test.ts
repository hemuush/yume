import { planNotifications } from './notificationPlan';

jest.mock('@/db/settings', () => ({ getCachedCurrency: () => 'INR' }));

const prefs = {
  morningEnabled: true,
  morningHour: 9,
  morningMinute: 0,
  eveningEnabled: true,
  eveningHour: 20,
  eveningMinute: 0,
  overspendAlerts: true,
  billAlerts: true,
  recurringAlerts: true,
  refundAlerts: true,
};
const input = {
  prefs,
  loans: [{ id: 'l1', counterparty: 'HDFC', dueDate: '2026-12-26', emiMinor: 1234500 }],
  alerts: [],
  attention: [{ kind: 'bill' as const, id: 'r1', label: 'Rent', date: '2026-12-27', amountMinor: 2000000 }],
  loggedToday: false,
  now: new Date(2026, 11, 25, 7),
};

it('leaves names and amounts out of every reminder while app lock is on', () => {
  const text = (hideDetails: boolean) =>
    planNotifications({ ...input, hideDetails })
      .notifications.map((n) => `${n.title}\n${n.body}`)
      .join('\n');
  expect(text(false)).toMatch(/HDFC[\s\S]*12,345/);
  expect(text(true)).not.toMatch(/HDFC|Rent|₹|12,345|20,000/);
  expect(text(true)).toContain('A loan payment needs a look');
});
