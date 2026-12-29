/**
 * Tracked (investment) accounts on real SQLite: value = latest update plus what moved after it; gain = value
 * minus what you put in plus what you took out.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({
  getDb: async () => mockTestDb,
}));

import { CREATE_TABLES_SQL } from '@/db/schema';
import {
  createAccount,
  createTransaction,
  deleteTransaction,
  restoreTransaction,
  listAccounts,
  getAccountBalance,
  deleteAccount,
} from '@/db/ledger';
import { createSavingsGoal, listSavingsGoals } from '@/db/savingsGoals';
import { getNetWorthTrend } from '@/db/reports';
import { updateAccount } from '@/db/accounts';
import {
  addValuation,
  updateValuation,
  deleteValuation,
  restoreValuation,
  listValuations,
  listValuationEvents,
} from '@/db/valuations';
import { listInvestmentHistory } from '@/db/investmentHistory';
import { buildBackupSnapshot, restoreFromSnapshot } from '@/lib/backup';
import { MAX_AMOUNT_MINOR } from '@/lib/amountLimits';
import { buildPortfolio, buildSeries } from '@/lib/portfolio';
import { toLocalIsoDate } from '@/lib/date';

async function reset() {
  await mockTestDb.execAsync(`
    DELETE FROM account_valuations; DELETE FROM transactions; DELETE FROM savings_goals; DELETE FROM accounts;
  `);
}

async function sip(from: string, to: string, date: string, amountMinor = 150000) {
  await createTransaction({ type: 'transfer', accountId: from, toAccountId: to, amountMinor, date });
}

/** The worked example: ₹30,000 opening, seven ₹1,500 SIPs, an update on 28 Sep, one more SIP on 1 Oct. */
async function indexFund() {
  const bank = await createAccount({ name: 'Bank one', type: 'bank', openingBalanceMinor: 5_000_000 });
  const fund = await createAccount({
    name: 'Index fund',
    type: 'savings',
    openingBalanceMinor: 3_000_000,
    tracked: true,
  });
  for (const m of ['03', '04', '05', '06', '07', '08', '09']) await sip(bank.id, fund.id, `2026-${m}-01`);
  return { bank, fund };
}

async function tracked(id: string) {
  const a = (await listAccounts()).find((x) => x.id === id);
  if (!a?.investment) throw new Error('not tracked');
  return { account: a, inv: a.investment };
}

describe('tracked accounts', () => {
  beforeAll(async () => {
    await mockTestDb.execAsync(CREATE_TABLES_SQL);
  });
  beforeEach(reset);

  it('saves the value and units together and rolls both back on a failed result read', async () => {
    const { fund } = await indexFund();
    const first = await addValuation(fund.id, { date: '2026-09-28', valueMinor: 4300000, units: 100 });
    expect((await tracked(fund.id)).account.investment?.units).toBe(100);
    const read = mockTestDb.getFirstAsync.bind(mockTestDb);
    const spy = jest.spyOn(mockTestDb, 'getFirstAsync').mockImplementation(async (sql, params) => {
      if (sql.includes('WHERE v.id = ?')) throw new Error('result unavailable');
      return read(sql, params);
    });
    try {
      await expect(
        updateValuation(first.id, { date: first.date, valueMinor: 4500000, units: 120 })
      ).rejects.toThrow('result unavailable');
      await expect(
        addValuation(fund.id, { date: '2026-10-01', valueMinor: 4600000, units: 130 })
      ).rejects.toThrow('result unavailable');
    } finally {
      spy.mockRestore();
    }
    expect(await listValuations(fund.id)).toEqual([first]);
    expect((await tracked(fund.id)).account.investment?.units).toBe(100);
  });

  it('takes the units held from the latest update only, not from one for an earlier date', async () => {
    const { fund } = await indexFund();
    const units = async () => (await tracked(fund.id)).inv.units;
    await addValuation(fund.id, { date: '2026-09-28', valueMinor: 4300000, units: 100 });
    const older = await addValuation(fund.id, { date: '2026-08-28', valueMinor: 4000000, units: 80 });
    expect(await units()).toBe(100);
    await updateValuation(older.id, { date: '2026-08-29', valueMinor: 4000000, units: 85 });
    expect(await units()).toBe(100);
    // Saving the latest day again, or moving an update to the latest day, does change them.
    await addValuation(fund.id, { date: '2026-09-28', valueMinor: 4300000, units: 110 });
    expect(await units()).toBe(110);
    await updateValuation(older.id, { date: '2026-10-05', valueMinor: 4500000, units: 120 });
    expect(await units()).toBe(120);
  });

  it('rolls back a value if its units cannot be persisted', async () => {
    const { fund } = await indexFund();
    const run = mockTestDb.runAsync.bind(mockTestDb);
    const spy = jest.spyOn(mockTestDb, 'runAsync').mockImplementation(async (sql, params) => {
      if (sql.startsWith('UPDATE accounts SET units')) throw new Error('units write failed');
      return run(sql, params);
    });
    try {
      await expect(
        addValuation(fund.id, { date: '2026-10-01', valueMinor: 4600000, units: 130 })
      ).rejects.toThrow('units write failed');
    } finally {
      spy.mockRestore();
    }
    expect(await listValuations(fund.id)).toEqual([]);
  });

  it('has no investment summary unless tracked', async () => {
    const bank = await createAccount({ name: 'Bank', type: 'bank' });
    const plain = await createAccount({ name: 'Plain pot', type: 'savings' });
    const accounts = await listAccounts();
    expect(accounts.find((a) => a.id === bank.id)?.investment).toBeUndefined();
    expect(accounts.find((a) => a.id === plain.id)?.investment).toBeUndefined();
  });

  it('only a savings account can be tracked', async () => {
    const bank = await createAccount({ name: 'Bank', type: 'bank', tracked: true });
    expect((await listAccounts()).find((a) => a.id === bank.id)?.investment).toBeUndefined();
  });

  it('shows the ledger balance and no gain before the first update', async () => {
    const { fund } = await indexFund();
    const { account, inv } = await tracked(fund.id);
    expect(account.currentBalanceMinor).toBe(3_000_000 + 7 * 150000);
    expect(inv.investedMinor).toBe(3_000_000 + 7 * 150000);
    expect(inv.gainMinor).toBeNull();
    expect(inv.valuedAt).toBeNull();
  });

  it('values it as the latest update plus what went in since (the worked example)', async () => {
    const { bank, fund } = await indexFund();
    await addValuation(fund.id, { date: '2026-09-28', valueMinor: 4_306_000 });
    await sip(bank.id, fund.id, '2026-10-01');
    const { account, inv } = await tracked(fund.id);
    expect(account.currentBalanceMinor).toBe(4_456_000);
    expect(inv.investedMinor).toBe(4_200_000);
    expect(inv.takenOutMinor).toBe(0);
    expect(inv.gainMinor).toBe(256_000);
    expect(inv.valuedAt).toBe('2026-09-28');
    expect(inv.lastValueMinor).toBe(4_306_000);
    expect(await getAccountBalance(fund.id)).toBe(4_456_000);
  });

  it('shows a loss as a negative gain', async () => {
    const { fund } = await indexFund();
    await addValuation(fund.id, { date: '2026-09-28', valueMinor: 3_900_000 });
    const { inv } = await tracked(fund.id);
    expect(inv.gainMinor).toBe(3_900_000 - 4_050_000);
  });

  it('keeps the gain when you take money out', async () => {
    const { bank, fund } = await indexFund();
    await addValuation(fund.id, { date: '2026-09-28', valueMinor: 4_306_000 });
    await sip(bank.id, fund.id, '2026-10-01');
    await createTransaction({
      type: 'transfer',
      accountId: fund.id,
      toAccountId: bank.id,
      amountMinor: 1_000_000,
      date: '2026-10-02',
    });
    const { account, inv } = await tracked(fund.id);
    expect(account.currentBalanceMinor).toBe(3_456_000);
    expect(inv.takenOutMinor).toBe(1_000_000);
    expect(inv.investedMinor).toBe(4_200_000);
    expect(inv.gainMinor).toBe(256_000);
  });

  it('uses the newest dated update, however it was entered', async () => {
    const { fund } = await indexFund();
    await addValuation(fund.id, { date: '2026-09-28', valueMinor: 4_300_000 });
    await addValuation(fund.id, { date: '2026-08-15', valueMinor: 4_000_000 });
    const { account, inv } = await tracked(fund.id);
    expect(inv.valuedAt).toBe('2026-09-28');
    expect(account.currentBalanceMinor).toBe(4_300_000);
  });

  it('replaces the update when the same date is saved twice', async () => {
    const { fund } = await indexFund();
    await addValuation(fund.id, { date: '2026-09-28', valueMinor: 4_300_000 });
    await addValuation(fund.id, { date: '2026-09-28', valueMinor: 4_310_000 });
    expect(await listValuations(fund.id)).toHaveLength(1);
    expect((await tracked(fund.id)).account.currentBalanceMinor).toBe(4_310_000);
  });

  it('lists updates newest first with the gain as of each date', async () => {
    const { bank, fund } = await indexFund();
    await addValuation(fund.id, { date: '2026-06-30', valueMinor: 3_700_000 });
    await addValuation(fund.id, { date: '2026-09-28', valueMinor: 4_306_000 });
    await sip(bank.id, fund.id, '2026-10-01');
    const list = await listValuations(fund.id);
    expect(list.map((v) => v.date)).toEqual(['2026-09-28', '2026-06-30']);
    expect(list[0]).toMatchObject({ investedMinor: 4_050_000, gainMinor: 256_000 });
    expect(list[1]).toMatchObject({ investedMinor: 3_600_000, gainMinor: 100_000 });
  });

  it('edits and deletes an update, and undoes the delete', async () => {
    const { fund } = await indexFund();
    const v = await addValuation(fund.id, { date: '2026-09-28', valueMinor: 4_300_000 });
    await updateValuation(v.id, { date: '2026-09-28', valueMinor: 4_100_000 });
    expect((await tracked(fund.id)).account.currentBalanceMinor).toBe(4_100_000);
    const snapshot = await deleteValuation(v.id);
    expect((await tracked(fund.id)).inv.gainMinor).toBeNull();
    await restoreValuation(snapshot);
    expect((await tracked(fund.id)).account.currentBalanceMinor).toBe(4_100_000);
  });

  it('rejects a bad value, a bad date and an untracked account', async () => {
    const { fund } = await indexFund();
    await expect(addValuation(fund.id, { date: '2026-09-28', valueMinor: -1 })).rejects.toThrow();
    await expect(addValuation(fund.id, { date: 'yesterday', valueMinor: 100 })).rejects.toThrow();
    const plain = await createAccount({ name: 'Plain', type: 'savings' });
    await expect(addValuation(plain.id, { date: '2026-09-28', valueMinor: 100 })).rejects.toThrow(
      /investment/
    );
  });

  it('can be switched off and on again, keeping its updates', async () => {
    const { fund } = await indexFund();
    await addValuation(fund.id, { date: '2026-09-28', valueMinor: 4_300_000 });
    await updateAccount(fund.id, {
      name: 'Index fund',
      type: 'savings',
      openingBalanceMinor: 3_000_000,
      tracked: false,
    });
    expect((await listAccounts()).find((a) => a.id === fund.id)?.investment).toBeUndefined();
    expect(await getAccountBalance(fund.id)).toBe(4_050_000);
    // Leaving `tracked` out keeps whatever it is now.
    const back = await updateAccount(fund.id, {
      name: 'Index fund',
      type: 'savings',
      openingBalanceMinor: 3_000_000,
    });
    expect(back.investment).toBeUndefined();
    const again = await updateAccount(fund.id, {
      name: 'Index fund',
      type: 'savings',
      openingBalanceMinor: 3_000_000,
      tracked: true,
    });
    expect(again.currentBalanceMinor).toBe(4_300_000);
  });

  it('won’t delete an account that has value updates', async () => {
    const { fund } = await indexFund();
    await addValuation(fund.id, { date: '2026-09-28', valueMinor: 4_300_000 });
    await expect(deleteAccount(fund.id)).rejects.toThrow(/archive/i);
  });

  it('counts the value toward a goal that follows the account', async () => {
    const { fund } = await indexFund();
    await addValuation(fund.id, { date: '2026-09-28', valueMinor: 4_300_000 });
    await createSavingsGoal({
      name: 'House',
      targetAmountMinor: 10_000_000,
      targetDate: null,
      linkedAccountId: fund.id,
      tracksAccount: true,
    });
    const goals = await listSavingsGoals();
    expect(goals[0].currentAmountMinor).toBe(4_300_000);
  });

  it('puts the value, not the cost, into net worth history', async () => {
    const fund = await createAccount({
      name: 'Index fund',
      type: 'savings',
      openingBalanceMinor: 100_000,
      tracked: true,
    });
    await addValuation(fund.id, { date: '2026-08-15', valueMinor: 150_000 });
    const trend = await getNetWorthTrend(4, new Date(2026, 9, 2));
    expect(trend.map((p) => p.netWorthMinor)).toEqual([100_000, 150_000, 150_000, 150_000]);
  });

  it('survives a backup round trip', async () => {
    const { fund } = await indexFund();
    await addValuation(fund.id, { date: '2026-09-28', valueMinor: 4_300_000 });
    const snapshot = await buildBackupSnapshot();
    expect(snapshot.tables.account_valuations).toHaveLength(1);
    await reset();
    await restoreFromSnapshot(snapshot);
    const { account, inv } = await tracked(fund.id);
    expect(account.currentBalanceMinor).toBe(4_300_000);
    expect(inv.gainMinor).toBe(250_000);
  });

  it('restores an older backup that has no valuations or tracked flag', async () => {
    const { fund } = await indexFund();
    const snapshot = await buildBackupSnapshot();
    delete snapshot.tables.account_valuations;
    snapshot.tables.accounts = snapshot.tables.accounts.map(({ tracked: _t, ...rest }) => rest);
    await restoreFromSnapshot(snapshot);
    const account = (await listAccounts()).find((a) => a.id === fund.id);
    expect(account?.investment).toBeUndefined();
    expect(account?.currentBalanceMinor).toBe(4_050_000);
  });
});

describe('listValuationEvents', () => {
  it('lists updates in a range, newest first, each with the one before it', async () => {
    const { fund } = await indexFund();
    await addValuation(fund.id, { date: '2031-09-12', valueMinor: 400_000_00 });
    await addValuation(fund.id, { date: '2031-10-24', valueMinor: 438_000_00 });
    const events = await listValuationEvents('2031-10-01', '2031-10-31');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      accountId: fund.id,
      valueMinor: 438_000_00,
      previousMinor: 400_000_00,
      previousDate: '2031-09-12',
    });
    const both = await listValuationEvents('2031-09-01', '2031-10-31');
    expect(both.map((e) => e.date)).toEqual(['2031-10-24', '2031-09-12']);
    expect(both[1].previousMinor).toBeNull();
  });

  it('ignores accounts that are no longer tracked', async () => {
    const { fund } = await indexFund();
    await addValuation(fund.id, { date: '2032-09-12', valueMinor: 100 });
    await updateAccount(fund.id, {
      name: fund.name,
      type: 'savings',
      openingBalanceMinor: 0,
      tracked: false,
    });
    expect(await listValuationEvents('2032-09-01', '2032-09-30')).toEqual([]);
  });
});

describe('a transfer on the day of a value update', () => {
  const today = toLocalIsoDate(new Date());
  /** Each transfer is stamped `minutes` from now, as if recorded then. */
  async function transferAt(from: string, to: string, amountMinor: number, minutes: number) {
    const tx = await createTransaction({
      type: 'transfer',
      accountId: from,
      toAccountId: to,
      amountMinor,
      date: today,
    });
    await mockTestDb.runAsync(`UPDATE transactions SET created_at = datetime('now', ?) WHERE id = ?`, [
      `${minutes} minutes`,
      tx.id,
    ]);
    return tx;
  }

  it('counts when recorded after it, and is already in it when recorded before', async () => {
    const { bank, fund } = await indexFund();
    await transferAt(bank.id, fund.id, 1_000_000, -5);
    await addValuation(fund.id, { date: today, valueMinor: 12_000_000 });
    expect((await tracked(fund.id)).account.currentBalanceMinor).toBe(12_000_000);
    const gain = (await tracked(fund.id)).inv.gainMinor;

    await transferAt(fund.id, bank.id, 3_000_000, 5);
    await transferAt(bank.id, fund.id, 500_000, 6);
    const after = await tracked(fund.id);
    expect(after.account.currentBalanceMinor).toBe(9_500_000);
    expect(after.inv.gainMinor).toBe(gain);
    expect(await getAccountBalance(fund.id)).toBe(9_500_000);
    expect((await listValuations(fund.id))[0].gainMinor).toBe(gain);

    const portfolio = buildPortfolio([after.account], 'INR', today);
    expect(buildSeries(portfolio, await listInvestmentHistory(), today).at(-1)?.valueMinor).toBe(9_500_000);

    // Typing today's value again covers all of it.
    await mockTestDb.runAsync(`UPDATE transactions SET created_at = datetime('now', '-1 minutes')`);
    await addValuation(fund.id, { date: today, valueMinor: 9_400_000 });
    expect((await tracked(fund.id)).account.currentBalanceMinor).toBe(9_400_000);
  });

  it('keeps values saved before this, or for a past day, as they were, through a backup too', async () => {
    const { bank, fund } = await indexFund();
    const value = await addValuation(fund.id, { date: today, valueMinor: 12_000_000 });
    await transferAt(fund.id, bank.id, 3_000_000, 5);
    const snapshot = await buildBackupSnapshot();
    await restoreFromSnapshot(JSON.parse(JSON.stringify(snapshot)));
    expect((await tracked(fund.id)).account.currentBalanceMinor).toBe(9_000_000);

    // A backup, or an install, from before the saved time was kept.
    for (const row of snapshot.tables.account_valuations) delete row.saved_at;
    await restoreFromSnapshot(snapshot);
    expect((await tracked(fund.id)).account.currentBalanceMinor).toBe(12_000_000);

    await updateValuation(value.id, { date: '2026-09-28', valueMinor: 4_300_000 });
    const [row] = await mockTestDb.getAllAsync<{ saved_at: string | null }>(
      'SELECT saved_at FROM account_valuations WHERE id = ?',
      [value.id]
    );
    expect(row.saved_at).toBeNull();
  });

  it('refuses a value over the most an amount can be, which a restore would refuse too', async () => {
    const { fund } = await indexFund();
    await expect(addValuation(fund.id, { date: today, valueMinor: MAX_AMOUNT_MINOR + 100 })).rejects.toThrow(
      'too large'
    );
    const value = await addValuation(fund.id, { date: today, valueMinor: MAX_AMOUNT_MINOR });
    await expect(
      updateValuation(value.id, { date: today, valueMinor: MAX_AMOUNT_MINOR + 100 })
    ).rejects.toThrow('too large');
    await expect(restoreFromSnapshot(await buildBackupSnapshot())).resolves.toBeDefined();
  });

  it('puts the value back when the later transfer is deleted, and moves it again when that is undone', async () => {
    const { bank, fund } = await indexFund();
    await addValuation(fund.id, { date: today, valueMinor: 12_000_000 });
    const value = async () => (await tracked(fund.id)).account.currentBalanceMinor;
    const tx = await transferAt(bank.id, fund.id, 1_000_000, 5);
    expect(await value()).toBe(13_000_000);
    const gone = await deleteTransaction(tx.id);
    expect(await value()).toBe(12_000_000);
    await restoreTransaction(gone);
    expect(await value()).toBe(13_000_000);
  });

  it('counts one dated ahead as in the value once its day has come and a value is typed', async () => {
    const { bank, fund } = await indexFund();
    // Saved days ago for today, before today's value.
    await transferAt(bank.id, fund.id, 1_000_000, -3 * 24 * 60);
    await addValuation(fund.id, { date: today, valueMinor: 12_000_000 });
    expect((await tracked(fund.id)).account.currentBalanceMinor).toBe(12_000_000);
  });

  it('goes back to the value before when today’s is deleted, and restores with its time', async () => {
    const { bank, fund } = await indexFund();
    const value = await addValuation(fund.id, { date: today, valueMinor: 12_000_000 });
    await transferAt(fund.id, bank.id, 2_000_000, 5);
    const snapshot = await deleteValuation(value.id);
    await restoreValuation(snapshot);
    expect((await tracked(fund.id)).account.currentBalanceMinor).toBe(10_000_000);
  });
});
