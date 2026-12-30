import { buildNeedsYouItems, splitDismissed, NeedsYouInput, BACKUP_NUDGE_MIN_TRANSACTIONS } from './needsYou';

const base = (over: Partial<NeedsYouInput> = {}): NeedsYouInput => ({
  budgets: [],
  backup: { folderUri: 'content://folder', lastResult: { ok: true }, snoozedUntil: null },
  transactionCount: 50,
  today: '2026-09-25',
  now: new Date(2026, 8, 25, 12),
  ...over,
});

const emi = (dueDate: string) => ({
  loanId: 'home',
  counterparty: 'Home loan',
  dueDate,
  emiAmountMinor: 987000,
});
const budget = (id: string, pct: number) => ({
  budget: { id },
  categoryName: id,
  percentUsed: pct,
  overBudget: pct > 100,
});

describe('buildNeedsYouItems', () => {
  it('does not dismiss a different loan with the same due date', () => {
    const [first] = buildNeedsYouItems(base({ emis: [emi('2026-09-25')] }));
    const next = buildNeedsYouItems(base({ emis: [{ ...emi('2026-09-25'), loanId: 'car' }] }));
    expect(splitDismissed(next, [first.key]).shown).toEqual(next);
    expect(splitDismissed(next, [first.key]).dismissed).toEqual([]);
  });
  it('is empty when nothing needs the user', () => {
    expect(buildNeedsYouItems(base())).toEqual([]);
  });

  it('points a charge that looks monthly at Recurring, once per category', () => {
    const items = buildNeedsYouItems(
      base({ monthlyPatterns: [{ key: 'sub-wifi', categoryName: 'Wifi', amountMinor: 64900 }] })
    );
    expect(items).toEqual([
      {
        key: 'looks-monthly-sub-wifi',
        tone: 'info',
        title: 'Wifi looks monthly',
        detail: 'Set it up once in Scheduled',
        amountMinor: 64900,
        action: 'recurring',
      },
    ]);
  });

  it('keeps a card bill in the card’s own currency', () => {
    const bill = { accountId: 'c', accountName: 'Travel', dueDate: '2026-09-26', leftToPayMinor: 5000 };
    expect(buildNeedsYouItems(base({ cardBills: [{ ...bill, currency: 'USD' }] }))[0]).toMatchObject({
      amountMinor: 5000,
      currency: 'USD',
    });
  });

  it('shows an EMI due today or overdue as urgent', () => {
    expect(buildNeedsYouItems(base({ emis: [emi('2026-09-25')] }))[0]).toMatchObject({
      key: 'emi-home-2026-09-25-due',
      tone: 'urgent',
      detail: 'Due today',
      amountMinor: 987000,
      action: 'loans',
      loanId: 'home',
    });
    expect(buildNeedsYouItems(base({ emis: [emi('2026-09-24')] }))[0].detail).toBe('Overdue by 1 day');
    expect(buildNeedsYouItems(base({ emis: [emi('2026-09-20')] }))[0].detail).toBe('Overdue by 5 days');
  });

  it('warns about an EMI in the next three days, gives a heads-up within two weeks, and ignores later ones', () => {
    expect(buildNeedsYouItems(base({ emis: [emi('2026-09-26')] }))[0]).toMatchObject({
      key: 'emi-home-2026-09-26-soon',
      tone: 'warn',
      detail: 'Due tomorrow',
    });
    expect(buildNeedsYouItems(base({ emis: [emi('2026-10-04')] }))[0]).toMatchObject({
      key: 'emi-home-2026-10-04-upcoming',
      tone: 'info',
      detail: 'Due in 9 days',
    });
    expect(buildNeedsYouItems(base({ emis: [emi('2026-10-10')] }))).toEqual([]);
  });

  it('counts days by calendar date across a month boundary', () => {
    const items = buildNeedsYouItems(base({ today: '2026-10-01', emis: [emi('2026-09-30')] }));
    expect(items[0].detail).toBe('Overdue by 1 day');
  });

  it('flags budgets at 90% or more, fullest first, and says when one is over', () => {
    const items = buildNeedsYouItems(
      base({ budgets: [budget('Food', 92.4), budget('Fuel', 40), budget('Shopping', 130)] })
    );
    expect(items.map((i) => [i.title, i.detail])).toEqual([
      ['Shopping budget', 'Over budget'],
      ['Food budget', '92% used'],
    ]);
    expect(buildNeedsYouItems(base({ budgets: [budget('Food', 89.9)] }))).toEqual([]);
  });

  it('flags a failed backup, but not a working one', () => {
    const failed = base({
      backup: { folderUri: 'content://f', lastResult: { ok: false }, snoozedUntil: null },
    });
    expect(buildNeedsYouItems(failed)[0]).toMatchObject({ key: 'backup-failed', tone: 'urgent' });
    expect(buildNeedsYouItems(base())).toEqual([]);
  });

  it('brings back a failed backup that was put away, once it fails on another day', () => {
    const key = (at: string) =>
      buildNeedsYouItems(
        base({ backup: { folderUri: 'content://f', lastResult: { ok: false, at }, snoozedUntil: null } })
      )[0].key;
    expect(key('2026-09-25T08:00:00')).toBe(key('2026-09-25T20:00:00'));
    expect(key('2026-09-26T08:00:00')).not.toBe(key('2026-09-25T08:00:00'));
  });

  it('counts a recent copy kept elsewhere as a backup, and says how old an older one is', () => {
    const items = (offPhoneCopyAt: string) =>
      buildNeedsYouItems(
        base({
          transactionCount: 50,
          backup: { folderUri: null, lastResult: null, snoozedUntil: null, offPhoneCopyAt },
        })
      );
    expect(items(new Date(2026, 8, 20).toISOString())).toEqual([]);
    expect(items(new Date(2026, 6, 1).toISOString())[0]).toMatchObject({
      key: 'backup-none',
      title: 'Back up soon',
    });
  });

  it('reminds about backups only once there is data worth losing, and respects a snooze', () => {
    const none = (count: number, snoozedUntil: string | null = null) =>
      base({ transactionCount: count, backup: { folderUri: null, lastResult: null, snoozedUntil } });
    expect(buildNeedsYouItems(none(BACKUP_NUDGE_MIN_TRANSACTIONS - 1))).toEqual([]);
    expect(buildNeedsYouItems(none(BACKUP_NUDGE_MIN_TRANSACTIONS))[0]).toMatchObject({
      key: 'backup-none',
      snoozable: true,
    });
    expect(buildNeedsYouItems(none(50, new Date(2026, 9, 25).toISOString()))).toEqual([]); // snoozed a month
    expect(buildNeedsYouItems(none(50, new Date(2026, 8, 1).toISOString()))).toHaveLength(1); // snooze over
  });

  it('orders urgent before warnings before info', () => {
    const items = buildNeedsYouItems(
      base({
        emis: [emi('2026-09-25')],
        budgets: [budget('Food', 95), budget('Fuel', 99)],
        backup: { folderUri: 'content://f', lastResult: { ok: false }, snoozedUntil: null },
      })
    );
    expect(items.map((i) => i.key)).toEqual([
      'emi-home-2026-09-25-due',
      'backup-failed',
      'budget-Fuel-near',
      'budget-Food-near',
    ]);
  });

  it('flags a budget running well ahead of the even-spending pace', () => {
    // 60% gone by the 10th, when even spending would be at a third.
    const [item] = buildNeedsYouItems(base({ today: '2026-09-10', budgets: [budget('Fuel', 60)] }));
    expect(item).toMatchObject({ key: 'budget-Fuel-ahead', detail: '60% used · ahead of pace' });
    expect(buildNeedsYouItems(base({ today: '2026-09-25', budgets: [budget('Fuel', 60)] }))).toEqual([]);
  });

  it('points to Tidy up and to a category well up on last month', () => {
    const items = buildNeedsYouItems(
      base({ tidyCount: 9, growing: { categoryId: 'food', name: 'Food', pctChange: 331.4 } })
    );
    expect(items.map((i) => [i.key, i.title, i.detail, i.action])).toEqual([
      ['tidy-9', 'Tidy up', '9 things to check', 'tidy'],
      ['grow-food-2026-09', 'Food is up 331%', 'Against last month so far', 'reports'],
    ]);
  });

  it('keys each item by its situation, so a dismissed one returns when things change', () => {
    const near = buildNeedsYouItems(base({ budgets: [budget('Food', 95)] }));
    const over = buildNeedsYouItems(base({ budgets: [budget('Food', 120)] }));
    expect(splitDismissed(near, [near[0].key]).shown).toEqual([]);
    expect(splitDismissed(over, [near[0].key]).shown).toHaveLength(1);
  });
});

describe('splitDismissed', () => {
  it('separates dismissed items from the ones still showing', () => {
    const items = buildNeedsYouItems(base({ tidyCount: 2, budgets: [budget('Food', 95)] }));
    const { shown, dismissed } = splitDismissed(items, ['tidy-2']);
    expect(shown.map((i) => i.key)).toEqual(['budget-Food-near']);
    expect(dismissed.map((i) => i.key)).toEqual(['tidy-2']);
  });
});

it('only alerts for the next seven days and reopens a dismissed shortfall if the amount changes', () => {
  const gap = {
    accountId: 'a',
    name: 'Bank',
    date: '2026-09-26',
    amountMinor: 100,
    currency: 'INR',
    canTransfer: true,
    availableMinor: 200,
    dueMinor: 300,
  };
  const items = buildNeedsYouItems(
    base({
      shortfalls: [
        gap,
        gap,
        { ...gap, date: '2026-09-27' },
        { ...gap, accountId: 'other', date: '2026-10-02' },
      ],
    })
  );
  expect(items).toMatchObject([{ tone: 'urgent', action: 'shortfall', title: 'Bank', amountMinor: 100 }]);
  expect(splitDismissed(items, [items[0].key]).shown).toEqual([]);
  expect(
    splitDismissed(buildNeedsYouItems(base({ shortfalls: [{ ...gap, amountMinor: 200 }] })), [items[0].key])
      .shown
  ).toHaveLength(1);
});

describe('EMIs of several loans', () => {
  const of = (loanId: string, dueDate: string) => ({ ...emi(dueDate), loanId, counterparty: loanId });
  const rows = (emis: NeedsYouInput['emis'], today = '2026-09-25') =>
    buildNeedsYouItems(base({ emis, today })).map((i) => [i.loanId, i.tone, i.detail, i.amountMinor]);

  it('gives every loan its own row, so dismissing one leaves the others', () => {
    const items = buildNeedsYouItems(base({ emis: [of('Car', '2026-09-10'), of('Home', '2026-09-20')] }));
    expect(items.map((i) => [i.title, i.detail])).toEqual([
      ['Car EMI', 'Overdue by 15 days'],
      ['Home EMI', 'Overdue by 5 days'],
    ]);
    expect(splitDismissed(items, [items[0].key]).shown).toEqual([items[1]]);
  });

  it('puts a loan’s missed EMIs in one row with their total, beside its next one', () => {
    expect(rows([of('Car', '2026-08-28'), of('Car', '2026-09-25'), of('Car', '2026-09-28')])).toEqual([
      ['Car', 'urgent', expect.stringMatching(/^2 EMIs unpaid since /), 1974000],
      ['Car', 'warn', 'Due in 3 days', 987000],
    ]);
  });

  it('brings a dismissed row back when the next EMI is missed too, but not when the older one is paid', () => {
    const key = (emis: NeedsYouInput['emis']) => buildNeedsYouItems(base({ emis }))[0].key;
    const [july, august] = [of('Car', '2026-07-31'), of('Car', '2026-08-31')];
    expect(key([july, august])).not.toBe(key([july]));
    expect(key([august])).toBe(key([july, august]));
  });

  it('keeps to two weeks ahead over a year end', () => {
    expect(rows([of('Car', '2027-01-08'), of('Home', '2027-01-09')], '2026-12-25')).toEqual([
      ['Car', 'info', 'Due in 14 days', 987000],
    ]);
  });
});
