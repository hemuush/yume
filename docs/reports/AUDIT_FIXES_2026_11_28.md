# App audit and fixes, 28 November 2026

The audit covered the working tree based on `12793e7f`. Three agents reviewed privacy, backup and recovery, and ledger writes. Findings were checked against their readers, writers, and user flows. This record describes the findings verified in those passes. Android device acceptance remains open.

## Privacy

| Finding | Effect | Fix and regression coverage |
| --- | --- | --- |
| [Home Upcoming reused stale data](../../src/features/home/useHomeData.ts) | A budget could remain visible while Home reloaded after its category became private. | Clear Upcoming and forecast data before a masked refresh. The Home regression holds the budget query open and checks the old budget is absent. |
| [What-if advice used private inputs](../../app/whatif.tsx) | Saving suggestions could reveal derived amounts and goal projections could reveal savings pace. | Exclude sensitive spending from advice and suppress goal pace while amounts are hidden. The scenario regression checks the recommendation and pace are absent. |
| [Reports Net worth could reveal private spending](../../src/features/reports/useReportsData.ts) | A sensitive purchase could move the chart even when the only account was an everyday bank account. | Omit Net worth in privacy mode. The report regression uses an everyday account to exercise that case. |
| [Home](../../src/features/home/HomeAccounts.tsx) and the [Accounts widget](../../src/widgets/data.ts) used balance-dependent presentation for masked accounts | A negative balance used debt coloring. On Home, a savings balance near zero also caused its tile to disappear. | Use neutral styling for masked balances and show eligible masked savings tiles independent of balance. The Home and widget regressions check these cases. |

## Backup and recovery

| Finding | Effect | Fix and regression coverage |
| --- | --- | --- |
| [Cleanup trusted a mixed backup folder](../../src/lib/localBackup.ts) | A readable backup could allow replacement or retention to remove an unreadable copy that might still be recoverable. | Manual and automatic writes preserve existing copies when a managed file is unreadable or uninspected. Tests cover mixed folders and files beyond the display limit. |
| [Undo preview could describe an older snapshot](../../src/lib/safetyCopy.ts) | Backup & Restore could offer Undo for a snapshot different from the one Undo was required to use. | Use the same strict lookup for preview and Undo. Tests cover an unreadable committed snapshot with an older copy present and the unavailable state on the screen. |

## Ledger integrity

| Finding | Effect | Fix and regression coverage |
| --- | --- | --- |
| [Loan payment validation ran before the write](../../src/db/loanPayments.ts) | An account could become ineligible after validation and still receive an installment or prepayment entry. | Validate account eligibility and read loan state within the write transaction. SQLite regressions change the account at the write boundary. |
| [Refund checks missed the reverse loan link](../../src/db/refundTracking.ts) | A loan installment could be marked as a purchase awaiting a refund or linked as a receipt. Imports shared the gap. | Check both link directions in refund actions and portable imports. Tests use real installment transactions. Private recovery copies retain compatibility with older records. |
| [Recurring rules deactivated on write errors](../../src/db/recurring.ts) | A temporary database error could silently stop future postings. | Disable invalid configurations within the transaction and leave temporary failures eligible for retry. A SQLite trigger regression verifies rollback and retry. |

## Verification

- The full Jest run passed 503 suites and identified one test that expected automatic deactivation after a temporary write failure. Its assertion was updated to check automatic retry and no duplicate postings. The entire affected suite passed on rerun. The combined result was 504 suites passing, 13,890 tests passing, and 3 skipped. The full run also reported a Jest worker shutdown warning.
- Focused runs passed for the Home and What-if screens, Reports, the Accounts widget, backup and Undo, loan and refund integrity, and recurring transactions.
- The performance and output parity suites passed, as did the 18 security checks, TypeScript, ESLint, formatting, and import cycle detection.
- The production dependency audit found three moderate entries in the Expo fingerprinting dependency chain for the same `minimatch` advisory. The npm remediation proposal would downgrade Expo SDK 58 to SDK 52. The lockfile was left unchanged.
- The isolated Android prebuild stopped making progress and was terminated. Generated native configuration, on-device cold startup, navigation frame pacing, widget rendering, and Android folder-provider behavior remain open.
