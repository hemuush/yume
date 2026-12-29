import { createRealDataTestDb } from '@/test-support/realDataTestDb';
let mockDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: jest.fn(async () => true) }));
import { CREATE_TABLES_SQL } from './schema';
import { createAccount, getAccountBalance } from './accounts';
import {
  createTransaction,
  deleteTransaction,
  getTransactionLink,
  undoTransactionEdit,
  updateTransaction,
} from './transactions';
import { getTransactionById } from './transactionQueries';
import {
  closeExpectedRefund,
  expectRefund,
  getExpectedRefund,
  listExpectedRefunds,
  receiveRefund,
  refundCandidates,
  undoRefundReceipt,
} from './refundTracking';
import { buildBackupSnapshot, restoreFromSnapshot } from '@/lib/backup';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';

const today = toLocalIsoDate(new Date());
const bought = addDaysToIsoDate(today, -3);
let bank: string, cash: string, purchase: string;

beforeEach(async () => {
  mockDb = createRealDataTestDb();
  await mockDb.execAsync(CREATE_TABLES_SQL);
  bank = (await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 1000000 }))
    .id;
  cash = (await createAccount({ name: 'Cash', type: 'cash', currency: 'INR', openingBalanceMinor: 1000000 }))
    .id;
  await mockDb.runAsync(
    "INSERT INTO categories (id, name, kind) VALUES ('food', 'Food', 'expense'), ('clothes', 'Clothes', 'expense')"
  );
  purchase = (
    await createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: 'food',
      amountMinor: 50000,
      date: bought,
      note: 'Shoes',
    })
  ).id;
});

const receive = (amountMinor: number) =>
  receiveRefund(purchase, { accountId: bank, amountMinor, date: today, receivedNow: true });
const edit = (change: Partial<Parameters<typeof updateTransaction>[1]>) =>
  updateTransaction(purchase, {
    type: 'expense',
    accountId: bank,
    categoryId: 'food',
    amountMinor: 50000,
    date: bought,
    note: 'Shoes',
    ...change,
  });
const receipts = () =>
  mockDb.getAllAsync<{ category_id: string; note: string; amount_minor: number }>(
    'SELECT category_id, note, amount_minor FROM transactions WHERE is_refund = 1'
  );

it('ties money received now to the purchase, and never lets it come to more than it cost', async () => {
  await receive(50000);
  expect(await getExpectedRefund(purchase)).toMatchObject({ receivedMinor: 50000, remainingMinor: 0 });
  await expect(receive(50000)).rejects.toThrow('more than this purchase cost');
  expect(await receipts()).toHaveLength(1);
  expect(await getAccountBalance(bank)).toBe(1000000);
});

it.each([0, -500, 0.5, NaN])('takes no refund of %p', async (amountMinor) => {
  await expect(receive(amountMinor)).rejects.toThrow();
  expect(await receipts()).toHaveLength(0);
  expect(await getExpectedRefund(purchase)).toBeNull();
});

it('expects nothing more after part of it came back, and still takes the rest later', async () => {
  await receive(20000);
  expect(await getExpectedRefund(purchase)).toMatchObject({ receivedMinor: 20000, remainingMinor: 0 });
  expect(await listExpectedRefunds()).toHaveLength(0);
  await receive(30000);
  expect(await getExpectedRefund(purchase)).toMatchObject({ receivedMinor: 50000, remainingMinor: 0 });
});

it('leaves an ordinary purchase again once the refund is undone', async () => {
  await receive(20000);
  await undoRefundReceipt((await getExpectedRefund(purchase))!.receipts[0].id);
  expect(await getExpectedRefund(purchase)).toBeNull();
  expect(await getTransactionLink(purchase)).toBeNull();
  await deleteTransaction(purchase);
});

it('keeps what was expected when more than that came back and is undone', async () => {
  await expectRefund(purchase, 30000, null);
  await receiveRefund(purchase, { accountId: bank, amountMinor: 30000, date: today });
  await receive(10000);
  const extra = (await getExpectedRefund(purchase))!.receipts.find((r) => r.amountMinor === 10000)!;
  await undoRefundReceipt(extra.id);
  expect(await getExpectedRefund(purchase)).toMatchObject({ expectedMinor: 30000, remainingMinor: 0 });
});

it('takes money for a refund that was no longer expected without expecting the rest again', async () => {
  await expectRefund(purchase, 50000, null);
  await receiveRefund(purchase, { accountId: bank, amountMinor: 10000, date: today });
  await closeExpectedRefund(purchase);
  await receive(15000);
  expect(await getExpectedRefund(purchase)).toMatchObject({ receivedMinor: 25000, remainingMinor: 0 });
});

it('links a refund saved on its own earlier instead of adding it twice', async () => {
  const loose = await createTransaction({
    type: 'income',
    isRefund: true,
    accountId: bank,
    categoryId: 'food',
    amountMinor: 50000,
    date: today,
  });
  expect((await refundCandidates(purchase)).map((c) => c.id)).toEqual([loose.id]);
  await receiveRefund(purchase, {
    accountId: bank,
    amountMinor: 1,
    date: today,
    existingRefundId: loose.id,
    receivedNow: true,
  });
  expect(await receipts()).toHaveLength(1);
  expect(await getExpectedRefund(purchase)).toMatchObject({ receivedMinor: 50000, remainingMinor: 0 });
});

it('lets a purchase with a refund be corrected, and its refund follows', async () => {
  await receive(20000);
  const day = addDaysToIsoDate(bought, 1);
  await edit({ accountId: cash, categoryId: 'clothes', note: 'Boots', date: day, amountMinor: 45000 });
  expect(await receipts()).toEqual([{ category_id: 'clothes', note: 'Boots', amount_minor: 20000 }]);
  expect(await getExpectedRefund(purchase)).toMatchObject({ receivedMinor: 20000, remainingMinor: 0 });
  // The refund stays in the account it came into.
  expect(await getAccountBalance(bank)).toBe(1020000);
  expect(await getAccountBalance(cash)).toBe(955000);
});

it('refuses only the edits its refund could not survive', async () => {
  await receive(20000);
  await expect(edit({ amountMinor: 19999 })).rejects.toThrow('refund already received');
  await edit({ amountMinor: 20000 });
  await expect(edit({ date: addDaysToIsoDate(today, 1) })).rejects.toThrow('dated after its refund');
  await mockDb.runAsync("INSERT INTO categories (id, name, kind) VALUES ('pay', 'Pay', 'income')");
  await expect(edit({ type: 'income', categoryId: 'pay' })).rejects.toThrow('Undo the refund');
  const usd = await createAccount({
    name: 'USD',
    type: 'bank',
    currency: 'USD',
    openingBalanceMinor: 100000,
  });
  await expect(edit({ accountId: usd.id })).rejects.toThrow('same currency');
  await expect(deleteTransaction(purchase)).rejects.toThrow('linked');
});

it('refuses a date after the day its refund is expected', async () => {
  await expectRefund(purchase, 50000, today);
  await expect(edit({ date: addDaysToIsoDate(today, 1) })).rejects.toThrow('refund is expected');
  await edit({ date: today });
});

it('leaves the note of a refund the person typed in themselves', async () => {
  const own = await createTransaction({
    type: 'income',
    isRefund: true,
    accountId: bank,
    categoryId: 'food',
    amountMinor: 50000,
    date: today,
    note: 'Shoes',
  });
  await receiveRefund(purchase, {
    accountId: bank,
    amountMinor: 1,
    date: today,
    existingRefundId: own.id,
    receivedNow: true,
  });
  await edit({ note: 'Boots', categoryId: 'clothes' });
  expect(await receipts()).toEqual([{ category_id: 'clothes', note: 'Shoes', amount_minor: 50000 }]);
});

it('brings an expected refund down to a lower price', async () => {
  await expectRefund(purchase, 50000, null);
  await edit({ amountMinor: 40000 });
  expect(await getExpectedRefund(purchase)).toMatchObject({ expectedMinor: 40000, remainingMinor: 40000 });
});

it('comes back whole from a backup, and from one made before refunds were recorded this way', async () => {
  await receive(20000);
  const snapshot = await buildBackupSnapshot();
  await restoreFromSnapshot(snapshot);
  await undoRefundReceipt((await getExpectedRefund(purchase))!.receipts[0].id);
  expect(await getExpectedRefund(purchase)).toBeNull();

  const older = JSON.parse(JSON.stringify(snapshot));
  for (const row of older.tables.refund_expectations) delete row.planned_minor;
  await restoreFromSnapshot(older);
  await undoRefundReceipt((await getExpectedRefund(purchase))!.receipts[0].id);
  // As before: what was expected is waited for again.
  expect(await getExpectedRefund(purchase)).toMatchObject({ expectedMinor: 20000, remainingMinor: 20000 });
});

describe('undoing an edit of a purchase with a refund', () => {
  const now = async () => (await getTransactionById(purchase))!;

  it('expects again what a lower price had brought down', async () => {
    await expectRefund(purchase, 50000, null);
    const before = await now();
    const saved = await edit({ amountMinor: 40000 });
    await undoTransactionEdit(before, saved);
    expect((await now()).amountMinor).toBe(50000);
    expect(await getExpectedRefund(purchase)).toMatchObject({ expectedMinor: 50000, remainingMinor: 50000 });
  });

  it('goes back through two edits, one at a time', async () => {
    await expectRefund(purchase, 45000, null);
    const [first, a] = [await now(), await edit({ amountMinor: 40000 })];
    const [second, b] = [await now(), await edit({ amountMinor: 30000 })];
    await undoTransactionEdit(second, b);
    expect((await getExpectedRefund(purchase))!.expectedMinor).toBe(40000);
    await undoTransactionEdit(first, a);
    expect((await getExpectedRefund(purchase))!.expectedMinor).toBe(45000);
  });

  it('keeps what was planned, for a receipt undone later', async () => {
    await expectRefund(purchase, 30000, null);
    await receiveRefund(purchase, { accountId: bank, amountMinor: 10000, date: today });
    await receive(25000); // 5,000 more than expected
    const before = await now();
    const row = () => mockDb.getFirstAsync('SELECT * FROM refund_expectations');
    const was = await row();
    const saved = await edit({ amountMinor: 35000 });
    await undoTransactionEdit(before, saved);
    expect(await row()).toEqual(was);
  });

  it('leaves an expectation changed since as the person set it, and a stopped one gone', async () => {
    await expectRefund(purchase, 50000, null);
    const before = await now();
    const saved = await edit({ amountMinor: 40000 });
    await expectRefund(purchase, 10000, null);
    await undoTransactionEdit(before, saved);
    expect((await getExpectedRefund(purchase))!.expectedMinor).toBe(10000);

    const again = await edit({ amountMinor: 5000 });
    await closeExpectedRefund(purchase);
    await undoTransactionEdit(before, again);
    expect(await getExpectedRefund(purchase)).toBeNull();
  });

  it('puts the refund’s category and label back, and refuses a second undo', async () => {
    await receive(20000);
    const before = await now();
    const saved = await edit({ categoryId: 'clothes', note: 'Boots', amountMinor: 30000 });
    await undoTransactionEdit(before, saved);
    expect(await receipts()).toEqual([{ category_id: 'food', note: 'Shoes', amount_minor: 20000 }]);
    await expect(undoTransactionEdit(before, saved)).rejects.toThrow('changed again since');
  });

  it('refuses to go back below what came in meanwhile', async () => {
    await edit({ amountMinor: 50000 });
    const before = await now();
    const saved = await edit({ amountMinor: 80000 });
    await receive(70000);
    await expect(undoTransactionEdit(before, saved)).rejects.toThrow('refund already received');
    expect((await now()).amountMinor).toBe(80000);
  });
});
