import { listReminderAttention } from './notificationData';
import { orderWishes, wishPrices } from './wishlist';
import { createRealDataTestDb } from '@/test-support/realDataTestDb';
const mockDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));
import { CREATE_TABLES_SQL } from './schema';
import { getAccountBalance } from './accounts';
import { saveWish, buyWish, listWishes, changeWishState, purchaseMatches, type WishDraft } from './wishlist';
import { getGoalReservationSummary } from './goalReservations';
import { createSavingsGoal, listSavingsGoals } from './savingsGoals';
import { buildBackupSnapshot, restoreFromSnapshot } from '@/lib/backup';
const draft: WishDraft = {
  name: 'Desk',
  price: 50000,
  reserved: 30000,
  account: 's',
  category: 'c',
  priority: 'high',
  url: 'https://example.com',
  note: 'Oak',
  target: '2027-05-01',
};
const payment = { date: '2025-10-01', account: 'b', category: 'c', amount: 45000, transfer: true };
const first = async () => (await listWishes())[0];
beforeEach(async () => {
  await mockDb.execAsync(CREATE_TABLES_SQL);
  await mockDb.execAsync(`DELETE FROM wishlist_items; DELETE FROM savings_goals; DELETE FROM transactions; DELETE FROM accounts; DELETE FROM categories;
 INSERT INTO accounts(id,type,name,currency,opening_balance_minor) VALUES ('s','savings','Savings','INR',50000),('b','bank','Bank','INR',50000),('cc','credit_card','Card','INR',0);
 INSERT INTO categories(id,kind,name) VALUES ('c','expense','Home');`);
});
it('shares the existing reserve pool, never duplicates goals or changes cash on save', async () => {
  await saveWish(draft);
  expect(await listSavingsGoals(true)).toHaveLength(0);
  expect((await getGoalReservationSummary('s')).availableMinor).toBe(20000);
  await expect(saveWish(draft)).rejects.toThrow('unreserved');
  await expect(saveWish({ ...draft, account: 'cc' })).rejects.toThrow();
  expect(await listWishes()).toHaveLength(1);
  expect(await getAccountBalance('s')).toBe(50000);
});
it('reserves only the difference when a wish is saved again', async () => {
  const id = await saveWish(draft);
  const original = await first();
  await saveWish(draft, original);
  await expect(saveWish(draft, original)).rejects.toThrow('changed');
  expect((await getGoalReservationSummary('s')).reservedMinor).toBe(30000);
  await saveWish({ ...draft, reserved: 35000 }, await first());
  expect((await getGoalReservationSummary('s')).reservedMinor).toBe(35000);
  expect(await listWishes()).toHaveLength(1);
  expect(await listSavingsGoals(true)).toEqual([]);
  expect(await wishPrices(id)).toHaveLength(1);
  expect(await getAccountBalance('s')).toBe(50000);
});
it('records one expense and the requested transfer, releases once and rejects a stale second purchase', async () => {
  await saveWish(draft);
  const w = await first();
  await buyWish(w, payment);
  await expect(buyWish(w, payment)).rejects.toThrow();
  expect(await getAccountBalance('s')).toBe(20000);
  expect(await getAccountBalance('b')).toBe(35000);
  expect((await getGoalReservationSummary('s')).reservedMinor).toBe(0);
  expect(await first()).toMatchObject({ actual: 45000, reserved: 0, account: null });
  expect(await purchaseMatches()).toHaveLength(0);
});
it('links an existing expense and recovers after removal without reposting', async () => {
  await saveWish({ ...draft, account: null, reserved: 0 });
  await buyWish(await first(), { ...payment, transfer: false });
  await changeWishState(await first(), 'unlink');
  const [existing] = await purchaseMatches();
  await buyWish(await first(), { existing });
  await changeWishState(await first(), 'remove');
  await changeWishState(await first(), 'restore');
  expect((await first()).purchase).toBe(existing.id);
  expect(await getAccountBalance('b')).toBe(5000);
});
it('deletes only removed wishes and keeps the recorded purchase and transfer', async () => {
  await saveWish(draft);
  await expect(changeWishState(await first(), 'delete')).rejects.toThrow('Remove this wish');
  await buyWish(await first(), payment);
  await changeWishState(await first(), 'remove');
  const stale = await first();
  await changeWishState(stale, 'restore');
  await expect(changeWishState(stale, 'delete')).rejects.toThrow('changed');
  await changeWishState(await first(), 'remove');
  await changeWishState(await first(), 'delete');
  expect(await listWishes()).toEqual([]);
  expect(await listSavingsGoals(true)).toEqual([]);
  expect(await wishPrices(stale.id)).toEqual([]);
  expect(await mockDb.getFirstAsync('SELECT goal_id FROM wish_preferences')).toBeNull();
  expect(await getAccountBalance('s')).toBe(20000);
  expect(await getAccountBalance('b')).toBe(35000);
  expect((await purchaseMatches())[0].id).toBe(stale.purchase);
});

it('rolls back a failed write after release and transfer', async () => {
  await saveWish(draft);
  await mockDb.execAsync(
    "CREATE TRIGGER fail_buy BEFORE INSERT ON transactions WHEN NEW.type='expense' BEGIN SELECT RAISE(ABORT,'blocked'); END;"
  );
  try {
    await expect(buyWish(await first(), payment)).rejects.toThrow();
  } finally {
    await mockDb.execAsync('DROP TRIGGER fail_buy');
  }
  expect((await first()).reserved).toBe(30000);
  expect(await getAccountBalance('s')).toBe(50000);
});
it('round trips wishes and rejects malformed backup links', async () => {
  await saveWish(draft);
  const snapshot = await buildBackupSnapshot();
  await changeWishState(await first(), 'remove');
  await restoreFromSnapshot(snapshot);
  expect(await first()).toMatchObject(draft);
  snapshot.tables.wishlist_items![0].goal_id = 'missing';
  await expect(restoreFromSnapshot(snapshot)).rejects.toThrow('wishlist');
  expect((await first()).reserved).toBe(30000);
});

it('updates the displayed purchase from the ledger and handles deletion and restoration', async () => {
  await saveWish(draft);
  await buyWish(await first(), { ...payment, transfer: false });
  const id = (await first()).purchase!;
  await mockDb.runAsync('UPDATE transactions SET amount_minor=42000 WHERE id=?', [id]);
  expect((await first()).actual).toBe(42000);
  await mockDb.runAsync('DELETE FROM transactions WHERE id=?', [id]);
  expect(await first()).toMatchObject({ purchase: id, actual: null, reserved: 0 });
  await mockDb.runAsync(
    "INSERT INTO transactions(id,account_id,category_id,type,date,amount_minor) VALUES(?,'b','c','expense','2025-10-01',42000)",
    [id]
  );
  expect((await first()).actual).toBe(42000);
});
it('protects reservations after the account balance falls and allows release', async () => {
  await saveWish(draft);
  await mockDb.runAsync("UPDATE accounts SET opening_balance_minor=10000 WHERE id='s'");
  const w = await first();
  await expect(buyWish(w, payment)).rejects.toThrow('reserved');
  expect((await first()).reserved).toBe(30000);
  await saveWish({ ...draft, reserved: 5000 }, w);
  await expect(saveWish(draft, w)).rejects.toThrow('changed');
  expect((await first()).reserved).toBe(5000);
});
it('can buy without funding, with a credit card and no transfer', async () => {
  await saveWish({ ...draft, account: null, reserved: 0 });
  await buyWish(await first(), { ...payment, account: 'cc', transfer: false });
  expect(await getAccountBalance('cc')).toBe(-45000);
  expect((await first()).actual).toBe(45000);
});

it('prevents an accidental duplicate expense and lets the user link instead', async () => {
  await saveWish(draft);
  await mockDb.runAsync(
    "INSERT INTO transactions(id,account_id,category_id,type,date,amount_minor) VALUES('original','b','c','expense','2025-10-01',45000)"
  );
  const w = await first();
  await expect(buyWish(w, payment)).rejects.toThrow('already exists');
  expect((await first()).reserved).toBe(30000);
  await buyWish(w, { existing: (await purchaseMatches())[0] });
  expect(await getAccountBalance('b')).toBe(5000);
  expect(await getAccountBalance('s')).toBe(50000);
});

it('shares money with ordinary goals and accepts a pre-wishlist backup', async () => {
  const old = await buildBackupSnapshot();
  old.formatVersion = 6;
  delete old.tables.wishlist_items;
  await mockDb.runAsync(
    "INSERT INTO savings_goals(id,name,target_amount_minor,linked_account_id,reserve_account,reserved_amount_minor) VALUES ('g','Fund',30000,'s',1,25000)"
  );
  await expect(saveWish(draft)).rejects.toThrow('unreserved');
  await saveWish({ ...draft, reserved: 25000 });
  const summary = await getGoalReservationSummary('s');
  expect(summary.availableMinor).toBe(0);
  expect(summary.goals.filter((g) => g.wish).map((g) => g.name)).toEqual(['Desk']);
  await restoreFromSnapshot(old);
  expect(await listWishes()).toEqual([]);
});

it('records changes in price only, preserves dates and clears reminders on purchase', async () => {
  const day = '2099-01-10';
  const id = await saveWish({ ...draft, reminder: day });
  await saveWish({ ...draft, name: 'New desk', reminder: day }, await first());
  await saveWish({ ...draft, price: 47000, reminder: day }, await first());
  const prices = await wishPrices(id);
  expect(prices.map((p) => p.price)).toEqual([47000, 50000]);
  const backup = await buildBackupSnapshot();
  expect(await listReminderAttention('2099-01-01', false, false)).toEqual([
    { kind: 'wish', label: '', date: day, id: 'wishlist' },
  ]);
  await buyWish(await first(), payment);
  expect(await listReminderAttention('2099-01-01', false, false)).toHaveLength(0);
  await restoreFromSnapshot(backup);
  expect(await wishPrices(id)).toEqual(prices);
  expect((await first()).reminder).toBe(day);
  await changeWishState(await first(), 'remove');
  await changeWishState(await first(), 'restore');
  expect((await first()).reminder).toBeNull();
});

it('keeps a manual order across restore without changing prices, reminders or reservations', async () => {
  await saveWish({ ...draft, reminder: '2099-06-01' });
  await saveWish({ ...draft, name: 'Lamp', reserved: 0, account: null });
  const reversed = (await listWishes()).reverse();
  await orderWishes(reversed);
  await expect(orderWishes(reversed)).rejects.toThrow('changed');
  await restoreFromSnapshot(await buildBackupSnapshot());
  const sorted = await listWishes();
  expect(sorted.map((w) => w.id)).toEqual(reversed.map((w) => w.id));
  expect(sorted.find((w) => w.name === 'Desk')).toMatchObject({ reserved: 30000, reminder: '2099-06-01' });
});

const follow = (account = 's') =>
  createSavingsGoal({
    name: 'Emergency ' + account,
    targetAmountMinor: 100000,
    linkedAccountId: account,
    targetDate: null,
    tracksAccount: true,
  });
const progress = async (account = 's') =>
  (await listSavingsGoals()).find((g) => g.linkedAccountId === account)!.currentAmountMinor;
it('prevents double counting on edit, failed increases, switching account and removal', async () => {
  await follow();
  await saveWish(draft);
  expect(await progress()).toBe(20000);
  await saveWish({ ...draft, reserved: 10000 }, await first());
  expect(await progress()).toBe(40000);
  await expect(saveWish({ ...draft, price: 60000, reserved: 60000 }, await first())).rejects.toThrow(
    'unreserved'
  );
  expect(await progress()).toBe(40000);
  await saveWish({ ...draft, account: 'b' }, await first());
  await follow('b');
  expect(await progress()).toBe(50000);
  expect(await progress('b')).toBe(20000);
  await changeWishState(await first(), 'remove');
  expect(await progress('b')).toBe(50000);
});
it('counts the transfer just once when buying a reserved wish', async () => {
  await follow();
  await saveWish(draft);
  await buyWish(await first(), payment);
  expect(await progress()).toBe(20000);
  expect((await getGoalReservationSummary('s')).reservedMinor).toBe(0);
});
it('floors progress during a shortfall and restores only real funds on release', async () => {
  await follow();
  await saveWish(draft);
  await mockDb.execAsync("UPDATE accounts SET opening_balance_minor=15000 WHERE id='s'");
  expect(await progress()).toBe(0);
  await saveWish({ ...draft, reserved: 10000 }, await first());
  expect(await progress()).toBe(5000);
});
