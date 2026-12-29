import { createRealDataTestDb } from '@/test-support/realDataTestDb';
const mockDb = createRealDataTestDb();
jest.mock('./client', () => ({ getDb: async () => mockDb }));
import { CREATE_TABLES_SQL } from './schema';
import { listEntriesToRecord, listReminderAttention } from './notificationData';
import * as settings from './settings/privacy';

beforeAll(async () => {
  jest.spyOn(settings, 'getHideSensitiveAmounts').mockResolvedValue(true);
  await mockDb.execAsync(CREATE_TABLES_SQL);
  await mockDb.runAsync(
    "INSERT INTO accounts (id,name,type) VALUES ('bank','Bank','bank'),('savings','Savings','savings')"
  );
  await mockDb.runAsync(
    "INSERT INTO categories (id,name,kind,is_sensitive) VALUES ('food','Food','expense',0),('private','Private','expense',1)"
  );
  for (const [id, type, active, category, account, end] of [
    ['bill', 'expense', 1, 'food', 'bank', null],
    ['paused', 'expense', 0, 'food', 'bank', null],
    ['salary', 'income', 1, 'food', 'bank', null],
    ['ended', 'expense', 1, 'food', 'bank', '2026-10-14'],
    ['hidden', 'expense', 1, 'private', 'bank', null],
    ['saved', 'expense', 1, 'food', 'savings', null],
  ] as const) {
    await mockDb.runAsync(
      "INSERT INTO recurring_rules (id,type,active,category_id,account_id,end_date,amount_minor,frequency,next_run_date,note) VALUES (?,?,?,?,?,?,1000,'monthly','2026-10-16',?)",
      [id, type, active, category, account, end, id]
    );
  }
  for (const [id, closed, date, category] of [
    ['pending', 0, '2026-10-15', 'food'],
    ['closed', 1, '2026-10-15', 'food'],
    ['settled', 0, '2026-10-15', 'food'],
    ['undated', 0, null, 'food'],
    ['private-refund', 0, '2026-10-15', 'private'],
  ] as const) {
    await mockDb.runAsync(
      "INSERT INTO transactions (id,type,account_id,category_id,amount_minor,date,note) VALUES (?,'expense','bank',?,1000,'2026-10-01',?)",
      [id, category, id]
    );
    await mockDb.runAsync(
      'INSERT INTO refund_expectations (id,transaction_id,expected_amount_minor,due_date,closed) VALUES (?,?,1000,?,?)',
      [id, id, date, closed]
    );
  }
  await mockDb.runAsync(
    "INSERT INTO transactions (id,type,account_id,category_id,amount_minor,date,is_refund) VALUES ('receipt','income','bank','food',1000,'2026-10-15',1)"
  );
  await mockDb.runAsync(
    "INSERT INTO refund_receipts (id,expectation_id,transaction_id) VALUES ('receipt','settled','receipt')"
  );
  await mockDb.runAsync(
    "INSERT INTO transactions (id,type,account_id,category_id,amount_minor,date,is_refund) VALUES ('partial','income','bank','food',400,'2026-10-15',1)"
  );
  await mockDb.runAsync(
    "INSERT INTO refund_receipts (id,expectation_id,transaction_id) VALUES ('partial','pending','partial')"
  );
});
afterAll(() => jest.restoreAllMocks());

it('includes active upcoming expenses and pending dated refunds, excluding paused/ended/private/settled entries', async () => {
  const rows = await listReminderAttention('2026-10-15', true, true);
  const bill = { kind: 'bill', id: 'bill', label: 'bill', amountMinor: 1000, currency: 'INR' };
  expect(rows).toEqual([
    { ...bill, date: '2026-10-16' },
    { ...bill, date: '2026-11-16' },
    { ...bill, date: '2026-12-16' },
    {
      kind: 'refund',
      id: 'pending',
      label: 'pending',
      date: '2026-10-15',
      amountMinor: 600,
      currency: 'INR',
    },
  ]);
  expect(await listReminderAttention('2026-10-15', false, false)).toEqual([]);
});

it('removes paused bills and closed refunds after changes, without creating ledger entries', async () => {
  const before = await mockDb.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM transactions');
  await mockDb.runAsync("UPDATE recurring_rules SET active=0 WHERE id='bill'");
  await mockDb.runAsync("UPDATE refund_expectations SET closed=1 WHERE id='pending'");
  expect(await listReminderAttention('2026-10-15', true, true)).toEqual([]);
  expect(await mockDb.getFirstAsync('SELECT COUNT(*) n FROM transactions')).toEqual(before);
});

it('omits an active recurring child of an archived category and includes it after the parent is restored', async () => {
  await mockDb.runAsync(
    "INSERT INTO categories (id,name,kind,archived) VALUES ('archived-parent','Archived','expense',1)"
  );
  await mockDb.runAsync(
    "INSERT INTO categories (id,name,kind,parent_id) VALUES ('active-child','Active child','expense','archived-parent')"
  );
  await mockDb.runAsync(
    "INSERT INTO recurring_rules (id,type,active,category_id,account_id,amount_minor,frequency,next_run_date,note) VALUES ('child-bill','expense',1,'active-child','bank',1000,'monthly','2026-10-16','Child bill')"
  );
  expect(await listReminderAttention('2026-10-15', true, false)).toEqual([]);
  await mockDb.runAsync("UPDATE categories SET archived=0 WHERE id='archived-parent'");
  expect((await listReminderAttention('2026-10-15', true, false)).slice(0, 1)).toEqual([
    {
      kind: 'bill',
      id: 'child-bill',
      label: 'Child bill',
      date: '2026-10-16',
      amountMinor: 1000,
      currency: 'INR',
    },
  ]);
});

it('announces a SIP and other transfers by where the money goes, a one-off amount only once, and hides savings', async () => {
  await mockDb.runAsync('DELETE FROM recurring_rules');
  await mockDb.runAsync(
    "INSERT INTO accounts (id,name,type,tracked) VALUES ('fund','Nifty fund','savings',1),('wallet','UPI','wallet',0)"
  );
  for (const [id, to, frequency, nextAmount] of [
    ['sip', 'fund', 'monthly', 2500],
    ['topup', 'wallet', 'daily', null],
  ] as const)
    await mockDb.runAsync(
      "INSERT INTO recurring_rules (id,type,active,account_id,to_account_id,amount_minor,next_amount_minor,frequency,next_run_date,note) VALUES (?,'transfer',1,'bank',?,1000,?,?,'2026-10-15','')",
      [id, to, nextAmount, frequency]
    );
  jest.mocked(settings.getHideSensitiveAmounts).mockResolvedValueOnce(false);
  // Today's run is not announced; the daily one only for tomorrow.
  expect(
    (await listReminderAttention('2026-10-14', true, false)).map((r) => [r.label, r.date, r.amountMinor])
  ).toEqual([
    ['SIP · Nifty fund', '2026-10-15', 2500],
    ['SIP · Nifty fund', '2026-11-15', 1000],
    ['SIP · Nifty fund', '2026-12-15', 1000],
    ['Bank → UPI', '2026-10-15', 1000],
  ]);
  jest.mocked(settings.getHideSensitiveAmounts).mockResolvedValue(true);
  expect(new Set((await listReminderAttention('2026-10-14', true, false)).map((r) => r.id))).toEqual(
    new Set(['topup'])
  );
});

it('lists every unanswered run of a "Confirm first" entry, income too, and none of an automatic one', async () => {
  await mockDb.runAsync('DELETE FROM recurring_rules');
  for (const [id, type, mode, category] of [
    ['rent', 'expense', 'confirm', 'food'],
    ['pay', 'income', 'confirm', 'food'],
    ['private-sip', 'expense', 'confirm', 'private'],
    ['auto', 'expense', 'automatic', 'food'],
  ] as const)
    await mockDb.runAsync(
      "INSERT INTO recurring_rules (id,type,active,category_id,account_id,amount_minor,frequency,next_run_date,note,posting_mode) VALUES (?,?,1,?,'bank',1000,'monthly','2026-08-05',?,?)",
      [id, type, category, id, mode]
    );
  jest.mocked(settings.getHideSensitiveAmounts).mockResolvedValue(true);
  const rows = await listEntriesToRecord('2026-10-01');
  expect(new Set(rows.map((r) => r.id))).toEqual(new Set(['rent', 'pay']));
  expect(rows.filter((r) => r.id === 'rent').map((r) => r.date)).toEqual([
    '2026-08-05',
    '2026-09-05',
    '2026-10-05',
    '2026-11-05',
    '2026-12-05',
  ]);
  expect(rows.find((r) => r.id === 'pay')).toMatchObject({ kind: 'record', income: true, label: 'pay' });
  // An unanswered run doesn't stop the day-before heads-up of the later ones.
  expect(
    (await listReminderAttention('2026-10-01', true, false)).filter((r) => r.id === 'rent').map((r) => r.date)
  ).toEqual(['2026-10-05', '2026-11-05', '2026-12-05']);
});

it('says nothing of a schedule once its account is archived', async () => {
  const ids = async () => (await listReminderAttention('2026-10-15', true, false)).map((r) => r.id);
  expect(await ids()).toContain('rent');
  await mockDb.runAsync("UPDATE accounts SET archived = 1 WHERE id = 'bank'");
  expect(await ids()).toEqual([]);
  await mockDb.runAsync("UPDATE accounts SET archived = 0 WHERE id = 'bank'");
});
