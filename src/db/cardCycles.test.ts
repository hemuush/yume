/**
 * A card's bill from its own entries in a real database: owed at statement day, paid and spent since, left,
 * and how it reaches Plan's Coming up and Home's Needs you. All figures are made up.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({
  getDb: async () => mockTestDb,
}));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction, listAccounts, updateAccount } from '@/db/ledger';
import { getCardCycle, listCardCycles } from './cardCycles';
import { listCardBillsDue } from './notificationData';
import { openCardBills } from '@/lib/cardCycle';
import { buildDueItems } from '@/features/plan/planOverview';
import { buildNeedsYouItems } from '@/features/home/needsYou';

let bank: string;
let card: string;
let food: string;

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
});

beforeEach(async () => {
  for (const table of ['deleted_entries', 'transactions', 'categories', 'accounts']) {
    await mockTestDb.runAsync(`DELETE FROM ${table}`);
  }
  bank = (
    await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 5_000_000 })
  ).id;
  card = (
    await createAccount({
      name: 'Millennia',
      type: 'credit_card',
      currency: 'INR',
      openingBalanceMinor: 0,
      creditLimitMinor: 10_000_000,
      statementDay: 5,
      dueDay: 25,
    })
  ).id;
  food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
});

const spend = (amountMinor: number, date: string) =>
  createTransaction({ type: 'expense', accountId: card, categoryId: food, amountMinor, date });
const pay = (amountMinor: number, date: string) =>
  createTransaction({ type: 'transfer', accountId: bank, toAccountId: card, amountMinor, date });

async function cardAccount() {
  return (await listAccounts()).find((a) => a.id === card)!;
}

describe('getCardCycle', () => {
  it('works out the statement, what was paid since, and what is left', async () => {
    await spend(900_000, '2026-08-20'); // last cycle
    await spend(330_000, '2026-09-05'); // on the statement day: still last cycle
    await pay(800_000, '2026-09-10'); // paid after the statement
    await spend(842_000, '2026-09-18'); // this cycle
    const cycle = (await getCardCycle(await cardAccount(), '2026-09-22'))!;
    expect(cycle).toMatchObject({
      statementDate: '2026-09-05',
      statementMinor: 1_230_000,
      paidSinceMinor: 800_000,
      leftToPayMinor: 430_000,
      spentThisCycleMinor: 842_000,
      dueDate: '2026-09-25',
      daysUntilDue: 3,
      accountName: 'Millennia',
    });
  });

  it('is nothing left once the statement is paid in full', async () => {
    await spend(500_000, '2026-08-28');
    await pay(500_000, '2026-09-12');
    const cycle = (await getCardCycle(await cardAccount(), '2026-09-22'))!;
    expect(cycle.leftToPayMinor).toBe(0);
  });

  it('is null for a card without both days, and for any other account', async () => {
    await updateAccount(card, {
      name: 'Millennia',
      type: 'credit_card',
      openingBalanceMinor: 0,
      creditLimitMinor: 10_000_000,
      statementDay: null,
      dueDay: null,
    });
    expect(await getCardCycle(await cardAccount(), '2026-09-22')).toBeNull();
    const bankAccount = (await listAccounts()).find((a) => a.id === bank)!;
    expect(await getCardCycle(bankAccount, '2026-09-22')).toBeNull();
    expect(await listCardCycles('2026-09-22')).toEqual([]);
  });

  it('keeps the days when a card is edited, and clears them if it stops being a card', async () => {
    await updateAccount(card, {
      name: 'Millennia',
      type: 'credit_card',
      openingBalanceMinor: 0,
      statementDay: 12,
      dueDay: 2,
    });
    expect(await cardAccount()).toMatchObject({ statementDay: 12, dueDay: 2 });
    await updateAccount(card, {
      name: 'Millennia',
      type: 'bank',
      openingBalanceMinor: 0,
      statementDay: 12,
      dueDay: 2,
    });
    expect(await cardAccount()).toMatchObject({ statementDay: null, dueDay: null });
  });
});

it('turns away a card day outside 1 to 31, or only one of the two', async () => {
  await expect(
    updateAccount(card, {
      name: 'Millennia',
      type: 'credit_card',
      openingBalanceMinor: 0,
      statementDay: 32,
      dueDay: 5,
    })
  ).rejects.toThrow('1 to 31');
  await expect(
    updateAccount(card, {
      name: 'Millennia',
      type: 'credit_card',
      openingBalanceMinor: 0,
      statementDay: 5,
      dueDay: null,
    })
  ).rejects.toThrow('or neither');
});

describe('a bill never paid', () => {
  // The card's own bill days: statement on the 5th, due on the 25th. It was added before any of these.
  beforeEach(async () => {
    await mockTestDb.runAsync("UPDATE accounts SET created_at = '2026-07-01 00:00:00'");
  });
  const cycleOn = async (today: string) => (await getCardCycle(await cardAccount(), today))!;
  const billsOn = async (today: string) =>
    openCardBills([await cycleOn(today)]).map((b) => [b.dueDate, b.leftToPayMinor]);

  it('stays overdue by its own due date after the next statement, with what the new one adds beside it', async () => {
    await spend(900_000, '2026-08-20');
    await spend(300_000, '2026-09-20');
    expect((await cycleOn('2026-09-30')).carried).toBeNull();
    expect(await billsOn('2026-10-05')).toEqual([
      ['2026-09-25', 900_000],
      ['2026-10-25', 300_000],
    ]);
    // A month on, both are late: together, since the first of them was due.
    expect(await billsOn('2026-11-06')).toEqual([['2026-09-25', 1_200_000]]);
  });

  it('is settled by money into the card, the oldest bill first, however late', async () => {
    await spend(900_000, '2026-08-20');
    await spend(300_000, '2026-09-20');
    await pay(500_000, '2026-10-07');
    expect(await billsOn('2026-10-08')).toEqual([
      ['2026-09-25', 400_000],
      ['2026-10-25', 300_000],
    ]);
    await pay(400_000, '2026-10-09');
    expect(await billsOn('2026-10-10')).toEqual([['2026-10-25', 300_000]]);
    await pay(300_000, '2026-10-11');
    expect(await billsOn('2026-10-12')).toEqual([]);
  });

  it('isn’t late when the card has a minimum due and that was paid', async () => {
    await mockTestDb.runAsync('UPDATE accounts SET min_due_bp = 500 WHERE id = ?', [card]);
    await spend(900_000, '2026-08-20');
    await pay(45_000, '2026-09-20');
    expect(await billsOn('2026-10-06')).toEqual([['2026-10-25', 855_000]]);
  });

  it('is never claimed for a bill due before the card was added', async () => {
    await mockTestDb.runAsync(
      "UPDATE accounts SET created_at = '2026-10-01 00:00:00', opening_balance_minor = -900000 WHERE id = ?",
      [card]
    );
    expect(await billsOn('2026-10-06')).toEqual([['2026-10-25', 900_000]]);
  });

  it('is overdue in Alerts and Scheduled, each bill once', async () => {
    await spend(900_000, '2026-08-20');
    await spend(300_000, '2026-09-20');
    const cycle = await cycleOn('2026-10-06');
    expect(buildDueItems([], [], [cycle]).map((i) => [i.key, i.dueDate])).toEqual([
      [`card-${card}`, '2026-09-25'],
      [`card-${card}-next`, '2026-10-25'],
    ]);
    const [alert, ...more] = buildNeedsYouItems({
      budgets: [],
      backup: { folderUri: 'x', lastResult: { ok: true }, snoozedUntil: null },
      transactionCount: 0,
      cardBills: [cycle],
      today: '2026-10-06',
      now: new Date(),
    });
    expect(alert).toMatchObject({ detail: 'Overdue by 11 days', amountMinor: 900_000 });
    expect(more).toEqual([]);
  });

  it('is what the reminders are told, with later due days while the card is in use', async () => {
    await spend(900_000, '2026-08-20');
    await spend(300_000, '2026-09-20');
    const due = async () => (await listCardBillsDue('2026-10-06')).map((b) => [b.date, b.amountMinor]);
    expect(await due()).toEqual([
      ['2026-09-25', 900_000],
      ['2026-10-25', 300_000],
      ['2026-11-25', undefined],
      ['2026-12-25', undefined],
    ]);
    await pay(1_200_000, '2026-10-06');
    expect(await due()).toEqual([]);
  });
});

describe('the bill in Coming up and Needs you', () => {
  const bill = { accountId: 'c1', accountName: 'Millennia', dueDate: '2026-09-25', leftToPayMinor: 430_000 };

  it('joins Coming up as a bill that opens Pay bill, only while something is left', () => {
    const items = buildDueItems([], [], [bill, { ...bill, accountId: 'c2', leftToPayMinor: 0 }]);
    expect(items).toEqual([
      {
        key: 'card-c1',
        title: 'Millennia bill',
        kind: 'bill',
        dueDate: '2026-09-25',
        amountMinor: 430_000,
        route: '/add-transaction?type=transfer&toAccountId=c1&amount=430000',
      },
    ]);
  });

  const needs = (today: string, cardBills = [bill]) =>
    buildNeedsYouItems({
      budgets: [],
      backup: { folderUri: 'x', lastResult: { ok: true }, snoozedUntil: null },
      transactionCount: 0,
      cardBills,
      today,
      now: new Date(),
    }).filter((i) => i.action === 'payCard');

  it('shows in Needs you in the last 5 days, and once it is late', () => {
    expect(needs('2026-09-19')).toHaveLength(0);
    expect(needs('2026-09-20')[0]).toMatchObject({ detail: 'Due in 5 days', tone: 'warn' });
    expect(needs('2026-09-24')[0]).toMatchObject({ detail: 'Due tomorrow', tone: 'warn' });
    expect(needs('2026-09-25')[0]).toMatchObject({ detail: 'Due today', tone: 'urgent' });
    expect(needs('2026-09-27')[0]).toMatchObject({
      detail: 'Overdue by 2 days',
      tone: 'urgent',
      payCard: { accountId: 'c1', amountMinor: 430_000 },
    });
  });

  it('never shows a paid bill', () => {
    expect(needs('2026-09-24', [{ ...bill, leftToPayMinor: 0 }])).toHaveLength(0);
  });

  it('comes back on the day after being dismissed while it was only "soon"', () => {
    expect(needs('2026-09-24')[0].key).not.toBe(needs('2026-09-25')[0].key);
  });
});

describe('what the reminders are told about a bill past its due day', () => {
  const late = async (today: string) =>
    (await listCardBillsDue(today)).filter((b) => b.date < today).map((b) => [b.date, b.neverLate]);
  beforeEach(async () => {
    await mockTestDb.runAsync("UPDATE accounts SET created_at = '2026-07-01 00:00:00'");
    await spend(900_000, '2026-08-20');
  });

  it('is late while nothing, or less than the minimum, was paid', async () => {
    expect(await late('2026-09-28')).toEqual([['2026-09-25', undefined]]);
    await mockTestDb.runAsync('UPDATE accounts SET min_due_bp = 500 WHERE id = ?', [card]);
    await pay(44_000, '2026-09-24');
    expect(await late('2026-09-28')).toEqual([['2026-09-25', undefined]]);
    await pay(1_000, '2026-09-25');
    expect(await late('2026-09-28')).toEqual([['2026-09-25', true]]);
  });

  it('is not claimed for one due before the card was added', async () => {
    await mockTestDb.runAsync("UPDATE accounts SET created_at = '2026-09-27 08:00:00' WHERE id = ?", [card]);
    expect(await late('2026-09-28')).toEqual([['2026-09-25', true]]);
  });

  it('is dropped, with the later ones, once the card is archived or its balance is set to nothing owed', async () => {
    await mockTestDb.runAsync(
      "INSERT INTO balance_corrections (id, account_id, date, amount_minor) VALUES ('fix', ?, '2026-09-26', 900000)",
      [card]
    );
    expect(await listCardBillsDue('2026-09-28')).toEqual([]);
    await mockTestDb.runAsync('DELETE FROM balance_corrections');
    expect((await listCardBillsDue('2026-09-28')).length).toBeGreaterThan(1);
    await mockTestDb.runAsync('UPDATE accounts SET archived = 1 WHERE id = ?', [card]);
    expect(await listCardBillsDue('2026-09-28')).toEqual([]);
  });

  it.each([
    ['owes more', -100_000, 1_000_000],
    ['owes less', 300_000, 600_000],
  ])('bills what the card was set to before its statement: %s', async (_what, amountMinor, billed) => {
    await mockTestDb.runAsync(
      "INSERT INTO balance_corrections (id, account_id, date, amount_minor) VALUES ('set', ?, '2026-09-01', ?)",
      [card, amountMinor]
    );
    try {
      expect(await getCardCycle(await cardAccount(), '2026-09-10')).toMatchObject({
        statementMinor: billed,
        leftToPayMinor: billed,
      });
    } finally {
      await mockTestDb.runAsync('DELETE FROM balance_corrections');
    }
  });

  it('comes round again each month on an old debt with nothing new on it, on the last day of a short one', async () => {
    await mockTestDb.runAsync('UPDATE accounts SET statement_day = 10, due_day = 31 WHERE id = ?', [card]);
    expect((await listCardBillsDue('2027-02-12')).map((b) => [b.date, b.amountMinor])).toEqual([
      ['2026-09-30', 900_000],
      ['2027-02-28', 900_000],
      ['2027-03-31', undefined],
      ['2027-04-30', undefined],
    ]);
  });
});
