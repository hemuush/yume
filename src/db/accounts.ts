import { found } from './found';
import { AccountRow } from './rows';
import { getDb, type AppDb } from './client';
import { cachedRows } from './readCache';
import { newId } from '@/lib/id';
import { captureRow, restoreRow, RowSnapshot } from './undoSnapshot';
import { getDefaultCurrency } from './settings';
import { Account, InvestmentKind } from '@/types';
import { isCycleDay } from '@/lib/cardCycle';
import { assertValidIsoDate } from '@/lib/date';
import { MAX_AMOUNT_MINOR } from '@/lib/amountLimits';
import {
  correctionsSql,
  ledgerFlowSql,
  valuationAdjSql,
  latestValuedAtSql,
  latestValueSql,
} from './valuationSql';
import { rebuildNotificationsAfterCommit } from './afterCommit';
import { countDeletedEntriesUsing } from './recentlyDeleted';

/** Accounts: balances (always derived from entries), create, edit, archive and delete (re-exported from ./ledger). */

// Balance is always DERIVED from opening_balance + ledger entries, never stored,
// so it can't drift out of sync with the transactions behind it.
export async function getAccountBalance(accountId: string): Promise<number> {
  const db = await getDb();
  const account = await db.getFirstAsync<{ opening_balance_minor: number }>(
    'SELECT opening_balance_minor FROM accounts WHERE id = ?',
    [accountId]
  );
  if (!account) throw new Error(`Account ${accountId} not found`);

  const inflow = await db.getFirstAsync<{ total: number | null }>(
    `SELECT SUM(amount_minor) as total FROM transactions
     WHERE (type = 'income' AND account_id = ?)
        OR (type = 'transfer' AND to_account_id = ?)`,
    [accountId, accountId]
  );
  const outflow = await db.getFirstAsync<{ total: number | null }>(
    `SELECT SUM(amount_minor) as total FROM transactions
     WHERE (type = 'expense' AND account_id = ?)
        OR (type = 'transfer' AND account_id = ?)`,
    [accountId, accountId]
  );

  const ledger = account.opening_balance_minor + (inflow?.total ?? 0) - (outflow?.total ?? 0);
  // A tracked account is worth its latest valuation plus what moved since; "Set actual balance" adds its corrections.
  const adj = await db.getFirstAsync<{ adj: number }>(
    `SELECT ${valuationAdjSql('a')} + ${correctionsSql('a')} AS adj FROM accounts a WHERE a.id = ?`,
    [accountId]
  );
  return ledger + (adj?.adj ?? 0);
}

/** The extra columns listAccounts selects (investment ones are null for an untracked account). */
interface BalanceColumns {
  current_balance_minor?: number | null;
  inv_adj?: number | null;
  inv_income?: number | null;
  inv_expense?: number | null;
  inv_in?: number | null;
  inv_out?: number | null;
  inv_valued_at?: string | null;
  inv_last_value?: number | null;
}

function rowToAccount(row: AccountRow & BalanceColumns): Account {
  const ledger = row.current_balance_minor ?? row.opening_balance_minor;
  const tracked = !!row.tracked;
  const adj = row.inv_adj ?? 0;
  const account: Account = {
    id: row.id,
    name: row.name,
    type: row.type,
    currency: row.currency,
    openingBalanceMinor: row.opening_balance_minor,
    currentBalanceMinor: ledger + (tracked ? adj : 0),
    creditLimitMinor: row.credit_limit_minor,
    statementDay: row.statement_day,
    dueDay: row.due_day,
    interestRateAnnualBp: row.interest_rate_annual_bp,
    minDueBp: row.min_due_bp ?? null,
    minDueFloorMinor: row.min_due_floor_minor ?? null,
    archived: !!row.archived,
    createdAt: row.created_at,
  };
  if (tracked) {
    const valuedAt = row.inv_valued_at ?? null;
    account.investment = {
      investedMinor: row.opening_balance_minor + (row.inv_in ?? 0),
      takenOutMinor: row.inv_out ?? 0,
      // value + taken out − invested, i.e. the valuation's gap plus income less expenses.
      gainMinor: valuedAt ? adj + (row.inv_income ?? 0) - (row.inv_expense ?? 0) : null,
      valuedAt,
      lastValueMinor: valuedAt ? (row.inv_last_value ?? null) : null,
      kind: (row.investment_kind as InvestmentKind | null) ?? null,
      fundingAccountId: row.funding_account_id ?? null,
      units: row.units ?? null,
      maturityDate: row.maturity_date ?? null,
      investedSince: row.invested_since ?? null,
    };
  }
  return account;
}

export async function listAccounts(includeArchived = false): Promise<Account[]> {
  // One shared read serves both lists: it adds up every balance from the ledger, and nearly every screen asks for it.
  const all = await cachedRows('accounts', readAccounts);
  return includeArchived ? all : all.filter((account) => !account.archived);
}

async function readAccounts(): Promise<Account[]> {
  const db = await getDb();
  // One grouped query for all balances (as getAccountBalance), not per-account queries in the shared queue.
  // CASE selects investment columns (valuation gap, in/out, latest update) only for tracked accounts.
  const flowSum = (when: string) =>
    `CASE WHEN a.tracked = 1 THEN COALESCE((SELECT SUM(${when}) FROM transactions t
       WHERE t.account_id = a.id OR t.to_account_id = a.id), 0) END`;
  const rows = await db.getAllAsync<AccountRow & BalanceColumns>(
    `SELECT a.*,
       a.opening_balance_minor + ${ledgerFlowSql('a')} AS current_balance_minor,
       ${valuationAdjSql('a')} AS inv_adj,
       ${flowSum(`CASE WHEN t.type = 'income' AND t.account_id = a.id THEN t.amount_minor ELSE 0 END`)} AS inv_income,
       ${flowSum(`CASE WHEN t.type = 'expense' AND t.account_id = a.id THEN t.amount_minor ELSE 0 END`)} AS inv_expense,
       ${flowSum(`CASE WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount_minor ELSE 0 END`)} AS inv_in,
       ${flowSum(`CASE WHEN t.type = 'transfer' AND t.account_id = a.id THEN t.amount_minor ELSE 0 END`)} AS inv_out,
       CASE WHEN a.tracked = 1 THEN ${latestValuedAtSql('a')} END AS inv_valued_at,
       CASE WHEN a.tracked = 1 THEN ${latestValueSql('a')} END AS inv_last_value
     FROM accounts a ORDER BY a.created_at ASC`
  );
  return rows.map(rowToAccount);
}

const INVESTMENT_KINDS: readonly InvestmentKind[] = [
  'mutual_fund',
  'stocks',
  'gold',
  'fixed_deposit',
  'ppf_epf',
  'other',
];

/**
 * What an investment's kind and funding account are allowed to be. Neither means anything on an account that is
 * not an investment, so both clear there. Funding must be a plain spendable account of the same currency (a
 * transfer cannot cross currencies), never the investment itself, a card or another investment. A link saved earlier
 * (`savedFundingId`) whose account has since become a card or an investment is dropped: the form no longer shows it, so
 * refusing the save would leave nothing to correct.
 */
async function resolveInvestmentLinks(
  db: AppDb,
  accountId: string | null,
  currency: string,
  isInvestment: boolean,
  kind: InvestmentKind | null | undefined,
  fundingAccountId: string | null | undefined,
  savedFundingId: string | null = null
): Promise<{ kind: InvestmentKind | null; fundingAccountId: string | null }> {
  if (!isInvestment) return { kind: null, fundingAccountId: null };
  if (kind != null && !INVESTMENT_KINDS.includes(kind)) throw new Error('Choose a valid kind of investment.');
  if (fundingAccountId == null) return { kind: kind ?? null, fundingAccountId: null };
  if (fundingAccountId === accountId) throw new Error('An investment can’t be paid from itself.');
  const funding = await db.getFirstAsync<{ type: string; currency: string; tracked: number }>(
    'SELECT type, currency, tracked FROM accounts WHERE id = ?',
    [fundingAccountId]
  );
  if (!funding) throw new Error('That funding account no longer exists.');
  if (funding.type === 'credit_card' || funding.tracked) {
    if (fundingAccountId === savedFundingId) return { kind: kind ?? null, fundingAccountId: null };
    throw new Error('Choose a bank, cash or wallet account to pay from.');
  }
  if (funding.currency !== currency)
    throw new Error(`Money can only come from an account in ${currency}, the same as this investment.`);
  return { kind: kind ?? null, fundingAccountId };
}

/** A card's statement and due days: both or neither, each a day of the month (1–31). */
function assertCycleDays(statementDay?: number | null, dueDay?: number | null): void {
  const s = statementDay ?? null;
  const d = dueDay ?? null;
  if ((s == null) !== (d == null))
    throw new Error('Set both the statement day and the bill due day, or neither');
  if (s != null && (!isCycleDay(s) || !isCycleDay(d!))) {
    throw new Error('Statement and due days are days of the month, from 1 to 31');
  }
}

/** A whole number of minor units within the app's amount cap: the same limit a backup restore applies to every amount. */
const isAmount = (n: number) => Number.isSafeInteger(n) && Math.abs(n) <= MAX_AMOUNT_MINOR;

function assertMinDue(bp: number | null | undefined, floor: number | null | undefined) {
  if (bp != null && (!Number.isSafeInteger(bp) || bp < 0 || bp > 10000))
    throw new Error('Minimum due must be between 0% and 100% of the statement');
  if (floor != null && (!isAmount(floor) || floor < 0))
    throw new Error('Minimum due floor must be a valid, non-negative whole number');
}

function assertHolding(
  units: number | null | undefined,
  rateBp: number | null | undefined,
  maturityDate: string | null | undefined,
  investedSince: string | null | undefined
) {
  if (units != null && (!Number.isFinite(units) || units < 0)) throw new Error('Units must be zero or more');
  if (rateBp != null && (!Number.isSafeInteger(rateBp) || rateBp < 0 || rateBp > 10000))
    throw new Error('Yearly rate must be between 0% and 100%');
  if (maturityDate != null) assertValidIsoDate(maturityDate);
  if (investedSince != null) assertValidIsoDate(investedSince);
}

export async function createAccount(input: {
  name: string;
  type: Account['type'];
  currency?: string;
  openingBalanceMinor?: number;
  creditLimitMinor?: number | null;
  statementDay?: number | null;
  dueDay?: number | null;
  interestRateAnnualBp?: number | null;
  /** A savings account whose value you update by hand (an investment). Ignored for any other type. */
  tracked?: boolean;
  /** An investment's kind; ignored unless tracked. */
  investmentKind?: InvestmentKind | null;
  /** The account an investment's money normally comes from; ignored unless tracked. */
  fundingAccountId?: string | null;
  /** A credit card's minimum due: basis points of the statement, and the least it can be. */
  minDueBp?: number | null;
  minDueFloorMinor?: number | null;
  /** A tracked account's units, yearly rate (basis points) and maturity date. */
  units?: number | null;
  rateBp?: number | null;
  maturityDate?: string | null;
  /** When a tracked account's opening money went in. */
  investedSince?: string | null;
}): Promise<Account> {
  if (!input.name.trim()) {
    throw new Error('Account name is required');
  }
  if (!isAmount(input.openingBalanceMinor ?? 0))
    throw new Error('Opening balance must be a valid whole number');
  if (input.creditLimitMinor != null && (!isAmount(input.creditLimitMinor) || input.creditLimitMinor < 0))
    throw new Error('Credit limit must be a valid, non-negative whole number');
  assertCycleDays(input.statementDay, input.dueDay);
  assertMinDue(input.minDueBp, input.minDueFloorMinor);
  assertHolding(input.units, input.rateBp, input.maturityDate, input.investedSince);
  const db = await getDb();
  const id = newId();
  const currency = input.currency ?? (await getDefaultCurrency());
  const isInvestment = input.type === 'savings' && !!input.tracked;
  let created: Account | null = null;
  await db.withTransactionAsync(async (tx) => {
    const links = await resolveInvestmentLinks(
      tx,
      null,
      currency,
      isInvestment,
      input.investmentKind,
      input.fundingAccountId
    );
    await tx.runAsync(
      `INSERT INTO accounts
        (id, name, type, currency, opening_balance_minor, credit_limit_minor, statement_day, due_day, interest_rate_annual_bp, tracked, investment_kind, funding_account_id, min_due_bp, min_due_floor_minor, units, maturity_date, invested_since)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.name.trim(),
        input.type,
        currency,
        input.openingBalanceMinor ?? 0,
        input.creditLimitMinor ?? null,
        input.statementDay ?? null,
        input.dueDay ?? null,
        (isInvestment ? input.rateBp : input.interestRateAnnualBp) ?? null,
        isInvestment ? 1 : 0,
        links.kind,
        links.fundingAccountId,
        input.type === 'credit_card' ? (input.minDueBp ?? null) : null,
        input.type === 'credit_card' ? (input.minDueFloorMinor ?? null) : null,
        isInvestment ? (input.units ?? null) : null,
        isInvestment ? (input.maturityDate ?? null) : null,
        isInvestment ? (input.investedSince ?? null) : null,
      ]
    );
    const row = await tx.getFirstAsync<AccountRow>('SELECT * FROM accounts WHERE id = ?', [id]);
    created = rowToAccount(found(row, 'account'));
  });
  return found<Account>(created, 'account');
}

interface UpdateAccountInput {
  name: string;
  type: Account['type'];
  openingBalanceMinor: number;
  creditLimitMinor?: number | null;
  /** A credit card's statement and bill due days (1–31); both or neither. Cleared for any other type. */
  statementDay?: number | null;
  dueDay?: number | null;
  /** Track a savings account's value by hand. Omitted keeps the current setting; any other type is never tracked. */
  tracked?: boolean;
  /** An investment's kind. Omitted keeps the current one; null clears it. Always cleared when not tracked. */
  investmentKind?: InvestmentKind | null;
  /** The account its money normally comes from. Omitted keeps the current one; null clears it. */
  fundingAccountId?: string | null;
  /** A credit card's minimum due (basis points of the statement, and its floor). Cleared for any other type. */
  minDueBp?: number | null;
  minDueFloorMinor?: number | null;
  /** A tracked account's units, yearly rate (basis points) and maturity. Omitted keeps the current value. */
  units?: number | null;
  rateBp?: number | null;
  maturityDate?: string | null;
  /** When a tracked account's opening money went in. */
  investedSince?: string | null;
}

/**
 * Edits an account. Currency is locked: amounts are minor units with no conversion, so a change would
 * misstate history. Opening balance is safe to edit: the balance is derived (opening + ledger entries).
 */
export async function updateAccount(id: string, input: UpdateAccountInput): Promise<Account> {
  if (!input.name.trim()) {
    throw new Error('Account name is required');
  }
  if (!isAmount(input.openingBalanceMinor)) {
    throw new Error('Opening balance must be a valid number');
  }
  assertCycleDays(input.statementDay, input.dueDay);
  assertMinDue(input.minDueBp, input.minDueFloorMinor);
  assertHolding(input.units, input.rateBp, input.maturityDate, input.investedSince);
  if (input.creditLimitMinor != null && (!isAmount(input.creditLimitMinor) || input.creditLimitMinor < 0)) {
    throw new Error('Credit limit must be a valid, non-negative number');
  }
  const db = await getDb();
  const isCard = input.type === 'credit_card';
  await db.withTransactionAsync(async (tx) => {
    const current = await tx.getFirstAsync<{
      tracked: number;
      currency: string;
      investment_kind: string | null;
      funding_account_id: string | null;
      units: number | null;
      maturity_date: string | null;
      invested_since: string | null;
      interest_rate_annual_bp: number | null;
    }>(
      'SELECT tracked, currency, investment_kind, funding_account_id, units, maturity_date, invested_since, interest_rate_annual_bp FROM accounts WHERE id = ?',
      [id]
    );
    if (!current) throw new Error('Account not found');
    const tracked =
      input.type !== 'savings' ? 0 : input.tracked === undefined ? current.tracked : input.tracked ? 1 : 0;
    const links = await resolveInvestmentLinks(
      tx,
      id,
      current.currency,
      !!tracked,
      input.investmentKind === undefined
        ? (current.investment_kind as InvestmentKind | null)
        : input.investmentKind,
      input.fundingAccountId === undefined ? current.funding_account_id : input.fundingAccountId,
      current.funding_account_id
    );
    if (input.type === 'savings') {
      // A savings account only takes transfers (assertSpendableAccount). Turning one with spending or income on
      // it into savings would leave entries that can't be edited where they are: Add has no savings account
      // to offer them, and saving them there is refused.
      const spendRow = await tx.getFirstAsync<{ n: number }>(
        `SELECT COUNT(*) AS n FROM transactions
         WHERE account_id = ? AND type != 'transfer'
           AND (SELECT type FROM accounts WHERE id = ?) != 'savings'`,
        [id, id]
      );
      const spendCount = spendRow?.n ?? 0;
      if (spendCount > 0) {
        throw new Error(
          `This account has ${spendCount} income or expense ${spendCount === 1 ? 'entry' : 'entries'} on it, and a savings account only takes transfers. Keep its type, or add a new savings account and move money there.`
        );
      }
      // Reject retyping an account an active recurring rule points at: the next run would throw in
      // assertSpendableAccount and silently deactivate the rule. Same as deleteCategory's rule check.
      const blockingRule = await tx.getFirstAsync<{ note: string | null }>(
        `SELECT note FROM recurring_rules WHERE account_id = ? AND type != 'transfer' AND active = 1 LIMIT 1`,
        [id]
      );
      if (blockingRule) {
        throw new Error(
          `A scheduled entry${blockingRule.note ? ` (“${blockingRule.note}”)` : ''} still posts income/expenses from this account. Pause or reassign it first.`
        );
      }
    }
    if (isCard || tracked) {
      const reserved = await tx.getFirstAsync<{ n: number }>(
        'SELECT COUNT(*) AS n FROM savings_goals WHERE reserve_account = 1 AND linked_account_id = ?',
        [id]
      );
      if (reserved?.n)
        throw new Error(
          'Switch reservation goals to manual tracking before making this account a credit card or tracked investment.'
        );
      // Investments can't be paid from a card or another investment, so theirs from this account go, as on a delete.
      await tx.runAsync('UPDATE accounts SET funding_account_id = NULL WHERE funding_account_id = ?', [id]);
    }
    await tx.runAsync(
      `UPDATE accounts SET name = ?, type = ?, opening_balance_minor = ?, credit_limit_minor = ?, statement_day = ?, due_day = ?, tracked = ?, investment_kind = ?, funding_account_id = ?, min_due_bp = ?, min_due_floor_minor = ?, units = ?, maturity_date = ?, invested_since = ?, interest_rate_annual_bp = ? WHERE id = ?`,
      [
        input.name.trim(),
        input.type,
        input.openingBalanceMinor,
        input.creditLimitMinor ?? null,
        isCard ? (input.statementDay ?? null) : null,
        isCard ? (input.dueDay ?? null) : null,
        tracked,
        links.kind,
        links.fundingAccountId,
        isCard ? (input.minDueBp ?? null) : null,
        isCard ? (input.minDueFloorMinor ?? null) : null,
        tracked ? (input.units === undefined ? current.units : input.units) : null,
        tracked ? (input.maturityDate === undefined ? current.maturity_date : input.maturityDate) : null,
        tracked ? (input.investedSince === undefined ? current.invested_since : input.investedSince) : null,
        // A card keeps the rate it was created with; a holding's rate is edited here.
        tracked
          ? input.rateBp === undefined
            ? current.interest_rate_annual_bp
            : input.rateBp
          : current.interest_rate_annual_bp,
        id,
      ]
    );
  });
  // The summary figures need the grouped query, not the bare row.
  const account = (await listAccounts(true)).find((a) => a.id === id);
  if (!account) throw new Error('Account not found');
  return account;
}

/** Remembers the units held by a tracked account (set by a units x price update), or clears them with null. */
export async function setHoldingUnits(id: string, units: number | null, handle?: AppDb): Promise<void> {
  if (units != null && (!Number.isFinite(units) || units < 0)) throw new Error('Units must be zero or more');
  const db = handle ?? (await getDb());
  await db.runAsync('UPDATE accounts SET units = ? WHERE id = ? AND tracked = 1', [units, id]);
}

export interface AccountFlow {
  /** Everything in: income plus transfers in from your other accounts. */
  inMinor: number;
  /** Everything out: expenses plus transfers out to your other accounts. */
  outMinor: number;
  incomeMinor: number;
  transferInMinor: number;
  expenseMinor: number;
  transferOutMinor: number;
}

/**
 * Money in (income, transfers in) vs out (expenses, transfers out) over an inclusive date range, kept apart
 * so pass-through accounts differ from spending ones. Own currency: no default-currency filter.
 */
export async function getAccountFlow(
  accountId: string,
  /** Without a start: everything up to `end`. */
  range: { start?: string; end: string }
): Promise<AccountFlow> {
  const db = await getDb();
  // From the beginning, each sum reads the account's covering index (the plus keeps SQLite off the date one, which
  // would look up every row of the account); a short range finds its few rows by date.
  const inRange = range.start == null ? '+date <= ?' : 'date >= ? AND date <= ?';
  const dates = range.start == null ? [range.end] : [range.start, range.end];
  const sumOf = (type: 'income' | 'expense' | 'transfer', side: 'account_id' | 'to_account_id') =>
    `(SELECT SUM(amount_minor) FROM transactions WHERE ${side} = ? AND type = '${type}' AND ${inRange})`;
  const row = await db.getFirstAsync<{
    income: number | null;
    transfer_in: number | null;
    expense: number | null;
    transfer_out: number | null;
  }>(
    `SELECT
       ${sumOf('income', 'account_id')} AS income,
       ${sumOf('transfer', 'to_account_id')} AS transfer_in,
       ${sumOf('expense', 'account_id')} AS expense,
       ${sumOf('transfer', 'account_id')} AS transfer_out`,
    [1, 2, 3, 4].flatMap(() => [accountId, ...dates])
  );
  const incomeMinor = row?.income ?? 0;
  const transferInMinor = row?.transfer_in ?? 0;
  const expenseMinor = row?.expense ?? 0;
  const transferOutMinor = row?.transfer_out ?? 0;
  return {
    inMinor: incomeMinor + transferInMinor,
    outMinor: expenseMinor + transferOutMinor,
    incomeMinor,
    transferInMinor,
    expenseMinor,
    transferOutMinor,
  };
}

/**
 * How many entries reference this account, either as the source or (for a transfer) the destination, those still in
 * Recently deleted included: the basis for offering Delete vs. Archive.
 */
export async function getAccountTransactionCount(accountId: string): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ total: number }>(
    'SELECT COUNT(*) as total FROM transactions WHERE account_id = ? OR to_account_id = ?',
    [accountId, accountId]
  );
  return (row?.total ?? 0) + (await countDeletedEntriesUsing(db, 'account', [accountId]));
}

/** The recurring entries that post into or out of an account: running now, and paused. */
export async function getAccountRuleCounts(accountId: string): Promise<{ active: number; paused: number }> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ active: number | null; paused: number | null }>(
    `SELECT SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS active, SUM(CASE WHEN active = 0 THEN 1 ELSE 0 END) AS paused
     FROM recurring_rules WHERE account_id = ? OR to_account_id = ?`,
    [accountId, accountId]
  );
  return { active: row?.active ?? 0, paused: row?.paused ?? 0 };
}

/**
 * Archives an account: hidden from pickers and totals, history kept (like `archiveCategory`), and linked loans'
 * `linked_account_id` keeps working (that FK is SET NULL only on real deletes). Recurring entries posting into
 * or out of it are paused, or they'd keep landing in an account hidden from every total. Unarchiving leaves
 * them paused to resume by hand.
 */
export async function archiveAccount(id: string): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    await tx.runAsync('UPDATE accounts SET archived = 1 WHERE id = ?', [id]);
    await tx.runAsync('UPDATE recurring_rules SET active = 0 WHERE account_id = ? OR to_account_id = ?', [
      id,
      id,
    ]);
  });
  await rebuildNotificationsAfterCommit();
}

export async function unarchiveAccount(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE accounts SET archived = 0 WHERE id = ?', [id]);
}

interface DeletedAccount extends RowSnapshot {
  /** Loans and goals that pointed at the account; the delete unlinks them (ON DELETE SET NULL), Undo relinks. */
  linkedLoanIds: string[];
  linkedGoalIds: string[];
  /** Investments paid from this account; the delete clears their funding link (ON DELETE SET NULL), Undo relinks. */
  linkedFundedIds?: string[];
}

/**
 * Permanently deletes a never-used account; one with history must be archived. Checked first so the user
 * gets a clear message, not the raw SQLite error from `ON DELETE RESTRICT` on `transactions.account_id`.
 */
export async function deleteAccount(id: string): Promise<DeletedAccount> {
  const db = await getDb();
  let snapshot: DeletedAccount | null = null;
  // Every check, the capture and the DELETE share one transaction: an entry (or value update, or repeating
  // rule) saved between a separate check and the delete can't slip past it.
  await db.withTransactionAsync(async (tx) => {
    const reservations = await tx.getFirstAsync<{ n: number }>(
      'SELECT COUNT(*) AS n FROM savings_goals WHERE reserve_account = 1 AND linked_account_id = ?',
      [id]
    );
    if (reservations?.n)
      throw new Error(
        'This account has reservation goals. Release them and switch their tracking mode before deleting the account.'
      );
    const valuations = await tx.getFirstAsync<{ total: number }>(
      'SELECT COUNT(*) AS total FROM account_valuations WHERE account_id = ?',
      [id]
    );
    if ((valuations?.total ?? 0) > 0) {
      throw new Error(
        'This account has value updates against it. Archive it instead of deleting, so its history stays intact.'
      );
    }
    const corrections = await tx.getFirstAsync<{ total: number }>(
      'SELECT COUNT(*) AS total FROM balance_corrections WHERE account_id = ?',
      [id]
    );
    if ((corrections?.total ?? 0) > 0) {
      throw new Error(
        'This account’s balance has been corrected. Archive it instead of deleting, so its history stays intact.'
      );
    }
    const countRow = await tx.getFirstAsync<{ total: number }>(
      'SELECT COUNT(*) as total FROM transactions WHERE account_id = ? OR to_account_id = ?',
      [id, id]
    );
    const count = countRow?.total ?? 0;
    if (count > 0) {
      throw new Error(
        `This account has ${count} ${count === 1 ? 'entry' : 'entries'} against it. Archive it instead of deleting, so its history stays intact.`
      );
    }
    const waiting = await countDeletedEntriesUsing(tx, 'account', [id]);
    if (waiting > 0) {
      throw new Error(
        `${waiting} ${waiting === 1 ? 'entry' : 'entries'} in Recently deleted ${waiting === 1 ? 'uses' : 'use'} this account and couldn’t be restored without it. Archive it instead, or delete ${waiting === 1 ? 'that entry' : 'those entries'} for good first.`
      );
    }
    // recurring_rules cascade on delete and Undo only restores the account row, so a rule would be lost for good.
    const rules = await tx.getFirstAsync<{ total: number }>(
      'SELECT COUNT(*) AS total FROM recurring_rules WHERE account_id = ? OR to_account_id = ?',
      [id, id]
    );
    if ((rules?.total ?? 0) > 0) {
      throw new Error(
        'This account has scheduled entries set up against it. Delete those first, or archive the account instead.'
      );
    }
    const row = await captureRow(tx, 'accounts', id);
    if (!row) throw new Error('This account is already deleted.');
    const loans = await tx.getAllAsync<{ id: string }>('SELECT id FROM loans WHERE linked_account_id = ?', [
      id,
    ]);
    const goals = await tx.getAllAsync<{ id: string }>(
      'SELECT id FROM savings_goals WHERE linked_account_id = ?',
      [id]
    );
    const funded = await tx.getAllAsync<{ id: string }>(
      'SELECT id FROM accounts WHERE funding_account_id = ?',
      [id]
    );
    await tx.runAsync('DELETE FROM accounts WHERE id = ?', [id]);
    snapshot = {
      ...row,
      linkedLoanIds: loans.map((l) => l.id),
      linkedGoalIds: goals.map((g) => g.id),
      linkedFundedIds: funded.map((a) => a.id),
    };
  });
  return snapshot as unknown as DeletedAccount;
}

/**
 * Undoes `deleteAccount` — re-inserts the exact row, never a fresh one, and relinks the loans and goals that
 * pointed at it (unless one has been given another account since).
 */
export async function restoreAccount(snapshot: DeletedAccount): Promise<void> {
  const db = await getDb();
  const id = String(snapshot.row.id);
  await db.withTransactionAsync(async (tx) => {
    await restoreRow(tx, { table: snapshot.table, row: snapshot.row });
    for (const loanId of snapshot.linkedLoanIds) {
      await tx.runAsync('UPDATE loans SET linked_account_id = ? WHERE id = ? AND linked_account_id IS NULL', [
        id,
        loanId,
      ]);
    }
    for (const fundedId of snapshot.linkedFundedIds ?? []) {
      await tx.runAsync(
        'UPDATE accounts SET funding_account_id = ? WHERE id = ? AND funding_account_id IS NULL',
        [id, fundedId]
      );
    }
    for (const goalId of snapshot.linkedGoalIds) {
      await tx.runAsync(
        'UPDATE savings_goals SET linked_account_id = ? WHERE id = ? AND linked_account_id IS NULL',
        [id, goalId]
      );
    }
  });
}
