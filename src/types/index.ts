// Core domain types for Yume — personal finance tracker.
// Money is always stored as integer minor units (paise) to avoid float errors.

export type AccountType = 'bank' | 'cash' | 'wallet' | 'credit_card' | 'savings';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: string; // ISO 4217, e.g. "INR"
  openingBalanceMinor: number;
  currentBalanceMinor: number; // derived on every read (opening balance + transactions), never stored; see DATA_MODEL.md
  /** What "Set actual balance" added to (or took off) that balance; missing when nothing was corrected. */
  correctedMinor?: number;
  creditLimitMinor: number | null; // credit_card only
  statementDay: number | null; // credit_card only, 1-31 (a short month uses its last day)
  dueDay: number | null; // credit_card only, 1-31 (a short month uses its last day)
  interestRateAnnualBp: number | null; // credit card’s rate, or a deposit’s / provident fund’s yearly rate; basis points
  minDueBp?: number | null; // credit_card only: minimum due as a share of the statement, basis points
  minDueFloorMinor?: number | null; // credit_card only: the least the minimum due can be
  archived: boolean;
  createdAt: string;
  /** Present only on a tracked account (value updated by hand); its currentBalanceMinor is then the value. */
  investment?: AccountInvestment;
}

/** What a tracked account has had put in, taken out and gained — gain is null until the first value update. */
export interface AccountInvestment {
  /** Invested so far (the opening figure, and what "Set actual balance" added to it) plus every transfer in. */
  investedMinor: number;
  takenOutMinor: number;
  gainMinor: number | null;
  /** ISO date of the latest value update. */
  valuedAt: string | null;
  /** What that update said it was worth. */
  lastValueMinor: number | null;
  /** What sort of holding it is, for the split on the Investments page; null when never set. */
  kind?: InvestmentKind | null;
  /** The account money normally comes from (Invest and SIPs default to it); null when never set. */
  fundingAccountId?: string | null;
  /** Units held, for the units x price update. Null when never entered. */
  units?: number | null;
  /** For a deposit or provident fund: when it matures (YYYY-MM-DD). */
  maturityDate?: string | null;
  /** When the money put in before Yume went in (YYYY-MM-DD); null when never set. */
  investedSince?: string | null;
}

export type InvestmentKind = 'mutual_fund' | 'stocks' | 'gold' | 'fixed_deposit' | 'ppf_epf' | 'other';

export type CategoryKind = 'income' | 'expense';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  parentId: string | null;
  icon: string;
  color: string;
  archived: boolean;
  sortOrder: number;
  /**
   * When on and the "hide savings & investment amounts" setting is also on, this category's amounts show masked
   * wherever they appear. A subcategory takes it from its parent too ("My SIP" under Investments).
   */
  isSensitive: boolean;
  /** The category's own flag, apart from its parent's (what its edit form switches). */
  ownIsSensitive?: boolean;
  /** A built-in category the app matches by name to auto-file loan / Friends & Family transactions — can't be deleted, archived, or renamed. */
  isSystem: boolean;
}

export type TransactionType = 'income' | 'expense' | 'transfer';
export type PaymentMode = 'cash' | 'debit' | 'credit' | 'upi' | 'bank_transfer' | 'other';

export interface Transaction {
  id: string;
  type: TransactionType;
  accountId: string; // source account (debited for expense/transfer)
  toAccountId: string | null; // destination account, transfer only
  categoryId: string | null; // null for transfers
  amountMinor: number; // always positive
  date: string; // ISO date
  note: string;
  paymentMode: PaymentMode | null;
  loanPaymentId: string | null; // set when this tx is a loan repayment/disbursement
  /** Shared by the parts of one split payment (one bill across several categories); null otherwise. */
  splitId: string | null;
  /** Money back for a purchase: stored as money in, it lowers its (expense) category's spending instead of counting as income. */
  isRefund: boolean;
  /** The recurring rule that posted it (a SIP, a subscription); null for an entry you made yourself. */
  ruleId?: string | null;
  /** Where the person dragged it within its day (0 = top); null/undefined when never reordered. */
  dayRank?: number | null;
  /** The whole split's total, on a part read from a list; undefined when not looked up. */
  splitTotalMinor?: number | null;
  createdAt: string;
}

export type LoanDirection = 'borrowed' | 'lent';
type LoanStatus = 'active' | 'closed' | 'defaulted';
export type LoanRateType = 'fixed' | 'floating';

export interface Loan {
  id: string;
  direction: LoanDirection;
  counterparty: string; // bank name or person’s name
  principalMinor: number;
  interestRateAnnualBp: number; // basis points, e.g. 950 = 9.50%
  tenureMonths: number;
  startDate: string;
  emiAmountMinor: number;
  outstandingPrincipalMinor: number;
  status: LoanStatus;
  linkedAccountId: string | null; // account disbursement/repayment flows through
  rateType: LoanRateType;
  personId: string | null; // optional link into the Friends & Family people table
  notes: string;
  createdAt: string;
  /** Due date of the earliest unpaid installment, or null once fully paid — not a stored column, joined in at query time. */
  nextDueDate: string | null;
  /** What this loan financed (e.g. "Home", "Car") — only meaningful for a borrowed loan; null if not tracked. */
  assetLabel: string | null;
  /** Current tracked value of that asset — offsets this loan's own net-worth contribution when set. Null (not 0) means "not tracked", not "worth nothing". */
  assetValueMinor: number | null;
}

export interface LoanPayment {
  id: string;
  loanId: string;
  transactionId: string | null;
  installmentNumber: number;
  dueDate: string;
  paidDate: string | null;
  emiAmountMinor: number;
  principalComponentMinor: number;
  interestComponentMinor: number;
  outstandingAfterMinor: number;
  status: 'pending' | 'paid' | 'overdue' | 'prepaid';
}

export interface SavingsGoal {
  /** Derived from the journal; history survives withdrawals back to zero. */
  hasHistory?: boolean;
  id: string;
  name: string;
  targetAmountMinor: number;
  currentAmountMinor: number;
  targetDate: string | null;
  linkedAccountId: string | null;
  /**
   * True when progress follows the linked account's balance: `currentAmountMinor` is then its unreserved balance
   * (never below zero), not hand-added money. Only ever true with a linked account.
   */
  tracksAccount: boolean;
  otherFollower?: string;
  /** Explicit earmark in the linked account; independent of manual and whole-account progress. */
  reservesAccount?: boolean;
  reservedAmountMinor?: number;
  /** Retained manual progress, even while following or reserving an account. */
  manualAmountMinor?: number;
  /** An optional note written at creation, sealed until the goal first reaches 100% — see contributeToGoal. */
  noteToSelf: string | null;
  /** Flips to true exactly once, the moment the completion reveal is shown — see markGoalLetterRevealed. */
  letterRevealed: boolean;
  /** The tile's built-in icon and palette colour; see lib/goalLook.ts for a goal that has none stored. */
  icon?: string;
  color?: string;
  archived: boolean;
  createdAt: string;
}

export interface Budget {
  id: string;
  categoryId: string;
  periodMonth: string; // "YYYY-MM"
  limitAmountMinor: number;
  rollover: boolean;
  /** What other budgets covered this month (below zero: what this one gave), already part of the limit. */
  movedMinor?: number;
}

export interface Person {
  id: string;
  name: string;
  notes: string;
  archived: boolean;
  createdAt: string;
}

// Informal IOU ledger. Positive amountMinor = the entry increased what the person owes you (you paid for
// them / lent cash). Negative = it reduced it (they repaid you, or you're settling a debt to them).
export interface PersonLedgerEntry {
  currency?: string;
  id: string;
  personId: string;
  transactionId: string | null;
  amountMinor: number;
  date: string;
  note: string;
  createdAt: string;
}

export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface RecurringRule {
  postingMode?: 'automatic' | 'confirm';
  /** The next run looks typed in by hand already (db/handEntry.ts), so it waits for a tap. */
  handEntered?: boolean;
  /** Its entry was deleted to be recorded again, so it waits to be recorded or skipped. */
  held?: boolean;
  nextAmountMinor?: number | null;
  scheduledDate?: string | null;
  id: string;
  /** The rule's real day of the month (a 31st rule clamped to the 30th still runs on the 31st when it can). */
  anchorDay?: number | null;
  type: TransactionType;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  amountMinor: number;
  note: string;
  paymentMode: PaymentMode | null;
  frequency: RecurrenceFrequency;
  intervalCount: number; // every N frequency units
  nextRunDate: string;
  endDate: string | null;
  active: boolean;
}

/** An inclusive calendar-date range, both ends YYYY-MM-DD — what every report/period query takes. */
export interface DateRange {
  start: string; // inclusive, YYYY-MM-DD
  end: string; // inclusive, YYYY-MM-DD
}
