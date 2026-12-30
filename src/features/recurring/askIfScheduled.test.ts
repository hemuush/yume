/** "Is this your rent?": what each answer hands back, and that putting the question away saves nothing. */
const mockFind = jest.fn();
jest.mock('@/db/dueRule', () => ({ findDueRule: (...a: unknown[]) => mockFind(...a) }));
type Button = { text: string; style?: string; onPress: () => void };
const mockAlert = jest.fn();
jest.mock('@/components/AppDialog', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));

import { askIfScheduled, askWhichAreScheduled } from './askIfScheduled';
import type { StagedTx } from '@/types/entry';

const due = (ruleId: string) => ({
  ruleId,
  name: 'Rent',
  dueDate: '2027-01-31',
  nextDate: '2027-02-28',
  oneOff: { amountMinor: null, scheduledDate: null },
});
const row = (id: string, over: Partial<StagedTx> = {}) =>
  ({
    id,
    kind: 'transaction',
    type: 'expense',
    accountId: 'bank',
    categoryId: 'rent',
    amountMinor: 100,
    date: '2027-01-28',
    note: '',
    ...over,
  }) as StagedTx;
/** Answers each question in turn with the button named. */
const answer = (...texts: string[]) =>
  mockAlert.mockImplementation((_t: string, _m: string, buttons: Button[]) => {
    const said = texts.shift();
    buttons.find((b) => b.text === said)!.onPress();
  });
const SEPARATE = 'No, it’s separate';

it('hands back the schedule, a separate entry, or that it was put away', async () => {
  mockFind.mockResolvedValue(due('r1'));
  answer('Yes, it is', SEPARATE, 'Cancel');
  expect(await askIfScheduled(row('a'))).toMatchObject({ ruleId: 'r1' });
  expect(await askIfScheduled(row('a'))).toBeNull();
  expect(await askIfScheduled(row('a'))).toBe('cancelled');
  // Back, or the app locking, presses the cancel button: it must not be an answer.
  const buttons = mockAlert.mock.calls[0][2] as Button[];
  expect(buttons.filter((b) => b.style === 'cancel').map((b) => b.text)).toEqual(['Cancel']);
});

it('asks nothing for a refund, when none matches, or when it can’t be looked up', async () => {
  mockFind.mockResolvedValue(due('r1'));
  expect(await askIfScheduled({ ...row('a'), isRefund: true })).toBeNull();
  mockFind.mockResolvedValue(null);
  expect(await askIfScheduled(row('a'))).toBeNull();
  mockFind.mockRejectedValue(new Error('locked'));
  expect(await askIfScheduled(row('a'))).toBeNull();
  expect(mockAlert).not.toHaveBeenCalled();
});

it('ties each entry of a batch to its own schedule, and saves none when put away', async () => {
  mockFind.mockImplementation(async (_e: unknown, except: Set<string>) =>
    due(except.has('r1') ? 'r2' : 'r1')
  );
  answer('Yes, it is', 'Yes, it is');
  const friend = { id: 'f', kind: 'friend' } as never;
  const rows = (await askWhichAreScheduled([row('a'), friend, row('b')]))!;
  expect(rows.map((r) => (r as StagedTx).settles?.ruleId)).toEqual(['r1', undefined, 'r2']);
  answer(SEPARATE, 'Cancel');
  expect(await askWhichAreScheduled([row('a'), row('b')])).toBeNull();
});
