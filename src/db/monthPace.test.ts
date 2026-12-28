/**
 * getMonthPaceInputs on real SQLite: everyday spending excludes system categories, other months/currencies;
 * "still due" counts pending EMIs and active recurring expenses not recorded yet, through month end.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({
  getDb: async () => mockTestDb,
}));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction } from '@/db/ledger';
import { getMonthPaceInputs, getStillToPayThisMonth } from '@/db/reports';

const run = (sql: string, params: any[] = []) => mockTestDb.runAsync(sql, params);

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  const bank = (await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 0 }))
    .id;
  const usd = (await createAccount({ name: 'Card', type: 'bank', currency: 'USD', openingBalanceMinor: 0 }))
    .id;
  const food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
  await run(`INSERT INTO categories (id, name, kind, is_system) VALUES ('emi', 'Loan EMI', 'expense', 1)`);

  const spend = (accountId: string, categoryId: string, amountMinor: number, date: string) =>
    createTransaction({ type: 'expense', accountId, categoryId, amountMinor, date });
  await spend(bank, food, 30000, '2026-09-02');
  await spend(bank, food, 20000, '2026-09-26');
  await spend(bank, 'emi', 1800000, '2026-09-05'); // system: not everyday
  await spend(bank, food, 99900, '2026-08-30'); // last month
  await spend(usd, food, 5000, '2026-09-10'); // another currency
  await spend(bank, food, 7000, '2026-09-28'); // after today

  await run(
    `INSERT INTO loans (id, direction, counterparty, principal_minor, interest_rate_annual_bp, tenure_months,
       start_date, emi_amount_minor, outstanding_principal_minor)
     VALUES ('l1', 'borrowed', 'Home', 1000000, 900, 12, '2026-01-01', 90000, 800000)`
  );
  const installment = (n: number, due: string, status = 'pending') =>
    run(
      `INSERT INTO loan_payments (id, loan_id, installment_number, due_date, emi_amount_minor,
         principal_component_minor, interest_component_minor, outstanding_after_minor, status)
       VALUES (?, 'l1', ?, ?, 90000, 80000, 10000, 0, ?)`,
      [`p${n}`, n, due, status]
    );
  await installment(1, '2026-09-10', 'paid');
  await installment(2, '2026-09-29'); // still due this month
  await installment(3, '2026-10-29'); // next month

  const rule = (id: string, type: string, amountMinor: number, next: string, active = 1) =>
    run(
      `INSERT INTO recurring_rules (id, type, account_id, category_id, amount_minor, frequency, next_run_date, active)
       VALUES (?, ?, ?, ?, ?, 'monthly', ?, ?)`,
      [id, type, bank, food, amountMinor, next, active]
    );
  await rule('r1', 'expense', 29900, '2026-09-30'); // due this month
  await rule('r2', 'expense', 50000, '2026-09-30', 0); // paused
  await rule('r3', 'income', 100000, '2026-09-30'); // income, not a bill
  await rule('r4', 'expense', 11100, '2026-10-01'); // next month
});

it('adds up everyday spending so far, and what is still due this month', async () => {
  expect(await getMonthPaceInputs('2026-09-26')).toEqual({
    everydaySpentMinor: 50000,
    dueRestOfMonthMinor: 90000 + 29900,
  });
});

it('keeps an unpaid EMI in the forecast on its due day and after, until it is marked paid', async () => {
  expect((await getMonthPaceInputs('2026-09-29')).dueRestOfMonthMinor).toBe(90000 + 29900);
  expect((await getMonthPaceInputs('2026-09-30')).dueRestOfMonthMinor).toBe(90000 + 29900);
});

describe('getStillToPayThisMonth', () => {
  it('adds pending EMIs this month and recurring bills still ahead', async () => {
    expect(await getStillToPayThisMonth('2026-09-26')).toBe(90000 + 29900);
  });

  it('counts an EMI due today', async () => {
    expect(await getStillToPayThisMonth('2026-09-29')).toBe(90000 + 29900);
  });

  it('counts an automatic bill due today until it has posted, and not after', async () => {
    // The app has not been opened yet, so the ledger does not hold it: the widget must not show that money as free.
    expect(await getStillToPayThisMonth('2026-09-30')).toBe(90000 + 29900);
    // Posting moves the rule on to its next run.
    await run(`UPDATE recurring_rules SET next_run_date = '2026-10-30' WHERE id = 'r1'`);
    expect(await getStillToPayThisMonth('2026-09-30')).toBe(90000);
    await run(`UPDATE recurring_rules SET next_run_date = '2026-09-30' WHERE id = 'r1'`);
  });

  it('reserves overdue EMIs and every recurring run not recorded yet, through month end', async () => {
    // October: unpaid EMI #2 from September and EMI #3 (29 Oct), the monthly ₹299 rule's runs on 30 Sep and 30 Oct, and
    // the ₹111 rule's run on 1 Oct (its next is in November).
    expect(await getStillToPayThisMonth('2026-10-05')).toBe(2 * 90000 + 2 * 29900 + 11100);
  });
});

it('counts a weekly bill every time it falls due in the rest of the month, not once', async () => {
  await run(
    `INSERT INTO recurring_rules (id, type, account_id, category_id, amount_minor, frequency, next_run_date, active)
     SELECT 'w1', 'expense', a.id, c.id, 5000, 'weekly', '2026-11-04', 1
     FROM accounts a, categories c WHERE a.name = 'Bank' AND c.name = 'Food'`
  );
  // 4, 11, 18 and 25 Nov, plus the monthly rules' unrecorded runs: ₹299 on 30 Sep, 30 Oct and 30 Nov, ₹111 on 1 Oct and
  // 1 Nov. The two EMIs never marked paid are still owed too.
  expect((await getMonthPaceInputs('2026-11-02')).dueRestOfMonthMinor).toBe(
    2 * 90000 + 4 * 5000 + 3 * 29900 + 2 * 11100
  );
});

describe('with savings & investment amounts hidden', () => {
  it('leaves a hidden category’s repeating payment and spending out', async () => {
    await run(
      `INSERT INTO categories (id, name, kind, is_sensitive) VALUES ('inv', 'Investments', 'expense', 1)`
    );
    await run(`INSERT INTO categories (id, name, kind, parent_id) VALUES ('sip', 'SIP', 'expense', 'inv')`);
    await run(
      `INSERT INTO recurring_rules (id, type, account_id, category_id, amount_minor, frequency, next_run_date, active)
       SELECT 's1', 'expense', a.id, 'sip', 1000000, 'monthly', '2026-12-20', 1 FROM accounts a WHERE a.name = 'Bank'`
    );
    await run(
      `INSERT INTO transactions (id, type, account_id, category_id, amount_minor, date)
       SELECT 'sx', 'expense', a.id, 'sip', 500000, '2026-12-02' FROM accounts a WHERE a.name = 'Bank'`
    );
    const shown = await getStillToPayThisMonth('2026-12-05');
    const hidden = await getStillToPayThisMonth('2026-12-05', true);
    expect(shown - hidden).toBe(1000000);
    const paceShown = await getMonthPaceInputs('2026-12-05');
    const paceHidden = await getMonthPaceInputs('2026-12-05', true);
    expect(paceShown.everydaySpentMinor - paceHidden.everydaySpentMinor).toBe(500000);
    expect(paceShown.dueRestOfMonthMinor - paceHidden.dueRestOfMonthMinor).toBe(1000000);
  });
});

it('leaves entries a repeating rule posted out of everyday spending, so rent is not carried over the month', async () => {
  await run(
    `INSERT INTO transactions (id, type, account_id, category_id, amount_minor, date, rule_id)
     SELECT 'rent1', 'expense', a.id, c.id, 1800000, '2027-05-01', 'r1'
     FROM accounts a, categories c WHERE a.name = 'Bank' AND c.name = 'Food'`
  );
  await run(
    `INSERT INTO transactions (id, type, account_id, category_id, amount_minor, date)
     SELECT 'tea1', 'expense', a.id, c.id, 4000, '2027-05-02'
     FROM accounts a, categories c WHERE a.name = 'Bank' AND c.name = 'Food'`
  );
  expect((await getMonthPaceInputs('2027-05-10')).everydaySpentMinor).toBe(4000);
});
