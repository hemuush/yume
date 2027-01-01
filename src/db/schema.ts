// SQLite DDL for Yume. Money = integer minor units. IDs = UUID text.
// Balances are never stored; db/ledger.ts recomputes them from ledger entries so no screen can desync one.

export const CREATE_TABLES_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('bank','cash','wallet','credit_card','savings')),
  currency TEXT NOT NULL DEFAULT 'INR',
  opening_balance_minor INTEGER NOT NULL DEFAULT 0,
  credit_limit_minor INTEGER,
  statement_day INTEGER,
  due_day INTEGER,
  interest_rate_annual_bp INTEGER,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  -- A savings account whose value you update by hand (an index fund, a stock
  -- basket): its balance is the latest valuation plus what moved since.
  tracked INTEGER NOT NULL DEFAULT 0,
  -- Only for a tracked account (an investment): what sort of holding it is, and the account its money
  -- normally comes from (Invest and SIPs default to it). The link clears if that account is deleted.
  investment_kind TEXT CHECK (investment_kind IN ('mutual_fund','stocks','gold','fixed_deposit','ppf_epf','other')),
  funding_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  -- A credit card's minimum due: a share of the statement (basis points) and the least it can be. Both
  -- optional; banks differ, so the card says what its own statement says.
  min_due_bp INTEGER,
  min_due_floor_minor INTEGER,
  -- Only for a tracked account: the units you hold (for units x price updates) and, for a deposit or provident
  -- fund, when it matures. Its yearly rate is interest_rate_annual_bp.
  units REAL,
  maturity_date TEXT,
  -- Only for a tracked account: when the money put in before Yume (its opening balance) went in, so the yearly
  -- return is worked out over the real time and not from the day the account was added.
  invested_since TEXT
);

-- What a tracked account was worth on a date, as you entered it. The balance
-- is still derived: value = ledger balance + the latest valuation's gap.
CREATE TABLE IF NOT EXISTS account_valuations (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  value_minor INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  -- When the value was typed in, if that was on its own date: entries of that day recorded later move the value.
  -- NULL (saved before this column, or for a past day) means the value already holds the whole day.
  saved_at TEXT
);

-- "Set actual balance": the signed difference between what an account really held and what its entries added up
-- to, on the day it was set. Part of the balance from that day on, never spending or income, and not an entry.
CREATE TABLE IF NOT EXISTS balance_corrections (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor != 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_balance_corrections_account ON balance_corrections(account_id, date);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('income','expense')),
  parent_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  icon TEXT NOT NULL DEFAULT 'tag',
  color TEXT NOT NULL DEFAULT '#6366F1',
  archived INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_sensitive INTEGER NOT NULL DEFAULT 0,
  -- Set for the handful of seeded categories the app looks up by name to
  -- auto-file real transactions (Loan EMI, Loan Repayment, Fees & Charges,
  -- Friends & Family). Blocked from delete / archive / rename so that match
  -- can't silently break. User-created categories are never system.
  is_system INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS loans (
  id TEXT PRIMARY KEY,
  direction TEXT NOT NULL CHECK (direction IN ('borrowed','lent')),
  counterparty TEXT NOT NULL,
  principal_minor INTEGER NOT NULL,
  interest_rate_annual_bp INTEGER NOT NULL,
  tenure_months INTEGER NOT NULL,
  start_date TEXT NOT NULL,
  emi_amount_minor INTEGER NOT NULL,
  outstanding_principal_minor INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','closed','defaulted')),
  linked_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  rate_type TEXT NOT NULL DEFAULT 'fixed' CHECK (rate_type IN ('fixed','floating')),
  person_id TEXT REFERENCES people(id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '',
  -- What a *borrowed* loan actually financed (a home, a vehicle), and its
  -- current tracked value — both null by default, matching the original
  -- "Yume doesn't track assets" behavior exactly for anyone who doesn't
  -- set one. Once set, the loan's own net-worth contribution becomes its
  -- real equity (asset value minus what's still owed) instead of counting
  -- pure debt with nothing offsetting it.
  asset_label TEXT,
  asset_value_minor INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS loan_payments (
  id TEXT PRIMARY KEY,
  loan_id TEXT NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  transaction_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,
  installment_number INTEGER NOT NULL,
  due_date TEXT NOT NULL,
  paid_date TEXT,
  emi_amount_minor INTEGER NOT NULL,
  principal_component_minor INTEGER NOT NULL,
  interest_component_minor INTEGER NOT NULL,
  outstanding_after_minor INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','overdue','prepaid'))
);

-- One row per applyRateChange call — otherwise a floating loan's rate
-- history is lost the moment it's overwritten, leaving no record of what
-- it used to be or when/why it changed (which mode was used, whether the
-- EMI or the tenure absorbed the difference).
CREATE TABLE IF NOT EXISTS loan_rate_changes (
  id TEXT PRIMARY KEY,
  loan_id TEXT NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  old_rate_annual_bp INTEGER NOT NULL,
  new_rate_annual_bp INTEGER NOT NULL,
  effective_date TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('keepEmi','keepTenure')),
  old_emi_amount_minor INTEGER NOT NULL,
  new_emi_amount_minor INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('income','expense','transfer')),
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  to_account_id TEXT REFERENCES accounts(id) ON DELETE RESTRICT,
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  -- No longer read or written (tags were never given a screen); kept so
  -- older databases and backups stay valid.
  tags TEXT NOT NULL DEFAULT '[]',
  payment_mode TEXT CHECK (payment_mode IN ('cash','debit','credit','upi','bank_transfer','other')),
  loan_payment_id TEXT REFERENCES loan_payments(id) ON DELETE SET NULL,
  -- Set only for a loan's disbursement/processing-fee/prepayment transactions
  -- (never for an EMI payment, which is linked the other way via
  -- loan_payments.transaction_id instead). ON DELETE CASCADE so deleting a
  -- loan removes these along with it, rather than leaving them behind as
  -- transactions with no loan to point back to.
  loan_id TEXT REFERENCES loans(id) ON DELETE CASCADE,
  -- Which of those loan_id rows this is (see db/loanTxKind.ts) — only a
  -- 'prepayment' actually reduces the loan's principal. NULL whenever
  -- loan_id is.
  loan_tx_kind TEXT CHECK (loan_tx_kind IN ('disbursement','fee','prepayment','prepayment_charge')),
  -- The parts of one split payment share this id: one bill, several categories.
  -- (Its index is created in runMigrations, after the column exists on older installs.)
  split_id TEXT,
  -- The recurring rule that posted this entry (a SIP shows as one in Activity); NULL when typed in by hand.
  rule_id TEXT,
  -- 1 on money back for a purchase: an income-type row against an expense
  -- category that lowers its spending instead of counting as income (see db/spendSql.ts).
  is_refund INTEGER NOT NULL DEFAULT 0,
  -- Where the person dragged this entry within its day (0 = top); NULL = never ordered,
  -- so it sits above ranked rows, newest first.
  day_rank INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (type != 'transfer' OR to_account_id IS NOT NULL),
  CHECK (type = 'transfer' OR category_id IS NOT NULL)
);

-- What a loan looked like just before a prepayment or a correction to the bank's figures, so the latest one can be
-- undone exactly (db/loanChanges.ts). Changes made before this table existed have no row and can't be undone.
CREATE TABLE IF NOT EXISTS loan_changes (
  id TEXT PRIMARY KEY,
  loan_id TEXT NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('prepayment','correction')),
  date TEXT NOT NULL,
  -- The entries it recorded (JSON list of ids): the prepayment and its charge. None for a correction.
  transaction_ids TEXT NOT NULL DEFAULT '[]',
  -- A correction's effect on what is owed (new less old); 0 for a prepayment, whose own entry says it.
  owed_change_minor INTEGER NOT NULL DEFAULT 0,
  -- The loan's figures and its unpaid EMIs before (JSON), and a key of the state it left.
  before_state TEXT NOT NULL,
  after_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_loan_changes_loan ON loan_changes(loan_id);

CREATE TABLE IF NOT EXISTS savings_goals (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  target_amount_minor INTEGER NOT NULL,
  current_amount_minor INTEGER NOT NULL DEFAULT 0,
  target_date TEXT,
  linked_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  -- An optional note written at goal creation, sealed (never shown) until a
  -- contribution first pushes the goal to 100% — see contributeToGoal's own
  -- comment. letter_revealed flips to 1 exactly once, the moment that
  -- reveal happens, so it's never shown as a "surprise" a second time.
  note_to_self TEXT,
  letter_revealed INTEGER NOT NULL DEFAULT 0,
  -- 1 = progress is the linked account's balance (worked out, never
  -- stored); current_amount_minor is then left alone, so switching back
  -- to adding money by hand brings the old amount back.
  track_account INTEGER NOT NULL DEFAULT 0,
  reserve_account INTEGER NOT NULL DEFAULT 0 CHECK (reserve_account IN (0, 1)),
  reserved_amount_minor INTEGER NOT NULL DEFAULT 0 CHECK (reserved_amount_minor >= 0),
  -- How the goal's tile looks: a built-in icon name and a palette colour. Null (a wish, or an older backup) is
  -- drawn from the name and the first colour (lib/goalLook.ts).
  icon TEXT,
  color TEXT,
  CHECK (reserve_account = 0 OR (track_account = 0 AND linked_account_id IS NOT NULL))
);

-- One reservation owner per wish. Retain the purchase ID across Activity delete/undo.
CREATE TABLE IF NOT EXISTS wishlist_items (
  goal_id TEXT PRIMARY KEY NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  priority TEXT NOT NULL CHECK(priority IN ('high','normal','later')),
  note TEXT NOT NULL DEFAULT '',
  product_url TEXT NOT NULL DEFAULT '',
  purchase_id TEXT UNIQUE,
  revision INTEGER NOT NULL DEFAULT 0 CHECK(revision >= 0)
);

CREATE TABLE IF NOT EXISTS wish_prices (
  goal_id TEXT NOT NULL REFERENCES wishlist_items(goal_id) ON DELETE CASCADE,
  revision INTEGER NOT NULL CHECK(revision >= 0),
  price_minor INTEGER NOT NULL CHECK(price_minor > 0),
  date TEXT NOT NULL,
  PRIMARY KEY(goal_id, revision)
);

CREATE TABLE IF NOT EXISTS wish_preferences (
  goal_id TEXT PRIMARY KEY NOT NULL REFERENCES wishlist_items(goal_id) ON DELETE CASCADE,
  reminder_date TEXT,
  position INTEGER
);

CREATE TABLE IF NOT EXISTS goal_activity (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
  amount_minor INTEGER NOT NULL CHECK (amount_minor != 0),
  balance_after_minor INTEGER NOT NULL CHECK (balance_after_minor >= 0),
  kind TEXT NOT NULL CHECK (kind IN ('manual','reservation','opening')),
  currency TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_goal_activity_goal ON goal_activity(goal_id, created_at);

CREATE TABLE IF NOT EXISTS budgets (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  period_month TEXT NOT NULL,
  limit_amount_minor INTEGER NOT NULL,
  rollover INTEGER NOT NULL DEFAULT 0,
  -- How much of this month's limit came from (or went to) other budgets when one covered another: part of
  -- limit_amount_minor already, kept so next month starts from the limit the person set.
  moved_minor INTEGER NOT NULL DEFAULT 0,
  UNIQUE (category_id, period_month)
);

-- People/Friends ledger: informal, interest-free IOUs. Distinct from the
-- loans table (which is for real, scheduled loans). A person's balance is
-- SUM(amount_minor) across their entries: positive = they owe you, negative
-- = you owe them.
CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS person_ledger_entries (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  transaction_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,
  amount_minor INTEGER NOT NULL,
  date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Recently deleted: an entry the user deleted, kept for 30 days as the exact
-- row (JSON) so it can be put back as it was. Not part of backups.
CREATE TABLE IF NOT EXISTS deleted_entries (
  id TEXT PRIMARY KEY,
  snapshot TEXT NOT NULL,
  deleted_at TEXT NOT NULL
);

-- Free-form key/value app settings (default currency, theme, etc).
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recurring_rules (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('income','expense','transfer')),
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  to_account_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  amount_minor INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  payment_mode TEXT,
  frequency TEXT NOT NULL CHECK (frequency IN ('daily','weekly','monthly','yearly')),
  interval_count INTEGER NOT NULL DEFAULT 1,
  next_run_date TEXT NOT NULL,
  end_date TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  -- The day-of-month a monthly/yearly rule really falls on (31 for "last
  -- day of every month" set up on Jan 31) — next_run_date alone can't hold
  -- it once a short month clamps it to Feb 28. Null on rules saved before
  -- this column existed, which fall back to next_run_date's own day.
  anchor_day INTEGER,
  posting_mode TEXT NOT NULL DEFAULT 'automatic' CHECK (posting_mode IN ('automatic','confirm')),
  next_amount_minor INTEGER CHECK (next_amount_minor > 0),
  scheduled_date TEXT,
  -- The run whose entry was deleted to be recorded again (db/keepDue.ts), and that entry. Waits while it is next.
  held_date TEXT,
  held_entry_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_account_valuations_account ON account_valuations(account_id, date);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_account ON transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category_id);
-- An account's full activity, transfers included (WHERE account_id = ? OR to_account_id = ?), needs this one as well
-- as the one above. The index on loan_id is made in runMigrations: older installs only get that column there.
CREATE INDEX IF NOT EXISTS idx_transactions_to_account ON transactions(to_account_id);
-- Removing an instalment makes SQLite look for entries pointing at it. Without this it read every entry once for each
-- unpaid EMI, so a prepayment on a long loan got slower with every entry ever made. Only linked entries are in it.
CREATE INDEX IF NOT EXISTS idx_transactions_loan_payment ON transactions(loan_payment_id)
  WHERE loan_payment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_loan_payments_loan ON loan_payments(loan_id);
CREATE INDEX IF NOT EXISTS idx_loan_rate_changes_loan ON loan_rate_changes(loan_id);
CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories(parent_id);
CREATE INDEX IF NOT EXISTS idx_person_ledger_person ON person_ledger_entries(person_id);
-- "Is this entry the cash side of a loan payment or a Friends & Family
-- entry?" — asked per entry by getTransactionLink and Tidy up's checks,
-- which otherwise scan both tables once for every transaction.
CREATE INDEX IF NOT EXISTS idx_loan_payments_transaction ON loan_payments(transaction_id);
CREATE INDEX IF NOT EXISTS idx_person_ledger_transaction ON person_ledger_entries(transaction_id);
-- An account's or a category's entries in date order (statements, Reports, the Activity filters) — read
-- straight off one index instead of fetching every row for the account and sorting it. Only columns that
-- have existed since the table was created: this runs on every launch, before any column migration.
CREATE INDEX IF NOT EXISTS idx_transactions_account_date ON transactions(account_id, date);
CREATE INDEX IF NOT EXISTS idx_transactions_category_date ON transactions(category_id, date);

CREATE TABLE IF NOT EXISTS refund_expectations (
  id TEXT PRIMARY KEY,
  transaction_id TEXT NOT NULL UNIQUE REFERENCES transactions(id) ON DELETE RESTRICT,
  expected_amount_minor INTEGER NOT NULL CHECK(expected_amount_minor > 0),
  due_date TEXT,
  closed INTEGER NOT NULL DEFAULT 0 CHECK(closed IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  -- What the person said to expect, when more than that came back ("Received now" raises the expected amount to what
  -- was received; 0 when nothing was expected). NULL: the expected amount is what they said.
  planned_minor INTEGER
);
CREATE TABLE IF NOT EXISTS refund_receipts (
  id TEXT PRIMARY KEY,
  expectation_id TEXT NOT NULL REFERENCES refund_expectations(id) ON DELETE RESTRICT,
  transaction_id TEXT NOT NULL UNIQUE REFERENCES transactions(id) ON DELETE RESTRICT,
  created_transaction INTEGER NOT NULL DEFAULT 0 CHECK(created_transaction IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_refund_receipts_expectation ON refund_receipts(expectation_id);
CREATE TABLE IF NOT EXISTS annual_bill_goals (
  rule_id TEXT PRIMARY KEY REFERENCES recurring_rules(id) ON DELETE RESTRICT,
  goal_id TEXT NOT NULL UNIQUE REFERENCES savings_goals(id) ON DELETE RESTRICT
);
`;
