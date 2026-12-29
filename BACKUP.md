# Backup and restore

## Current backup contract

Backup and onboarding compare transaction IDs to identify entries missing from the selected file. Unknown dates stay unknown. Edits to a matching entry can still be replaced. A folder change saves its location, timestamp and status together.

Yume reads back the private recovery file before replacing data. Undo checks the committed restore ID before offering a finalized file. The loan rounding migration verifies a separate staged copy before replacing the previous one.

- With app lock enabled, sharing a JSON backup, starting backups in a new folder and adopting a folder during restore require device authentication. Scheduled writes to an approved folder continue without prompting.
- Both JSON export paths reject output above the 150 MiB restore limit before writing. Unsupported future formats block rotation. A fresh scan can supply cached summaries for display. Overwrite decisions always read the files again.

- **Backup & restore** opens from Settings and **Export** from the share icon on Reports, on the period shown there (a month, a year, an April to March year, or picked days). Backup shows the folder backup status, the automatic schedule and recent restore points, then Save backup file and Restore from file. Export separately offers a period, PDF or Excel, and a pinned Create action. PDF/Excel files are reports; the full JSON backup is the restorable copy.
- New backups are plain JSON, format version 8, containing the tables explicitly listed in [backup.ts](src/lib/backup.ts). Format-1 through format-7 files remain readable. Recently deleted records are not included. Sharing a copy sends it to the destination the user selects. A category's icon is a built-in name or the person's own emoji, saved as text; a restore keeps either, and turns anything else in the file into the default tag icon rather than refusing the backup. The emoji look different between phone brands and a very new one can show as an empty box on an old phone, but the backup holds the emoji itself, so it comes back right.
- Android folder access uses a persisted storage grant. Choosing a folder scans existing valid files before a write; newer folder data requires an explicit choice rather than silent replacement. Once this phone has backed up there, a file named for a future day (made while a clock was ahead) no longer counts as newer data; it is kept. Restore replaces records; it does not merge ledgers.
- Backup and onboarding restore keep ledger transactions when an older wishlist link points to an incompatible payment. The app reports how many links it removed. Missing transactions retain their links for recovery.
- Snapshot table reads are serialized in one exclusive database section. Restore validates data and foreign-key consistency; unknown columns and tables emptied by older backups are reported.
- Restore repairs exact legacy labels on app-created linked refund receipts inside the restore transaction, matching startup repair. Manually linked refunds and custom receipt text are preserved.
- A folder backup is on the same phone, so Settings says “Backed up on this phone” and never “safe” for it alone. After Save backup file, Yume asks whether the copy left the phone (Android doesn't tell it) and only a yes is recorded (`last_off_phone_copy_at`); one from the last 30 days counts as kept elsewhere.
- A restore on a phone with no backup folder asks for one. Backup reminders put away or postponed on the source phone don't come along, in either direction. A dismissed “Last backup failed” returns when the backup fails on another day.
- The phone keeps its folder URI and last-backup status. Already-set app-lock, Hide amounts and widget-detail preferences take precedence; a fresh install can adopt those preferences from the backup.
- The start-up repairs stamp (`repairs_version`) describes one phone's own tables. Backups omit it and restore clears it, so the next launch repairs restored data and a newer phone's stamp can't make an older build skip columns after an update.
- The unfinished-entry recovery setting (`entry_draft_v1`) is local transient state: snapshots omit it, imports ignore it and restore clears pending recovery. A draft never becomes a transaction through restore.
- Notification permission-request history and topic scheduling receipts belong to this phone; imports preserve local values and ignore the source phone's values. Topic receipts are omitted from exports. Queued spending alerts keep their provenance and creation time, while their OS acceptance markers are stripped on export/import so restored alerts can be scheduled on this phone.
- Daily backup is due on a different local calendar day; weekly/monthly use elapsed windows. Maintenance runs while the app is open, catching up recurring entries first. It is not guaranteed background execution.
- A successful managed daily write replaces same-day managed files only after reading the new file back and confirming its contents exactly match the snapshot. Failed verification preserves previous files and leaves the last successful backup time unchanged. Retention keeps the newest 14 managed daily backup files, ordered by the day in each file name. Exported copies are outside this policy. An automatic run first checks this phone's own last-backup record and reads the folder only when a backup is due. If a managed backup is unreadable, automatic and manual writes skip replacing or pruning existing files. Initial-folder preservation also skips replacing or pruning existing files.
- The private recovery copy contains the data present before a restore. Its own timestamp/counts must be shown. Putting it back is another restore, not selection of the latest folder file.
- File imports on Backup and onboarding check the picker size or fall back to `File.size` before reading, with a 150 MiB ceiling. Local-folder reads check the provider's reported size before reading and check the actual content before parsing. Providers that omit or misreport the size still require a read, so very large files need device testing.
- After a successful restore, folder-setting adoption is separate metadata. Its failure appears in Restore complete and does not prevent settings/reminder resync or falsely report a failed data restore. Onboarding retries without a safety copy automatically only when entries, accounts and loans are all empty.
- Forget folder removes Yume's saved folder reference and stops automatic use. It does not delete backups or explicitly revoke Android's persisted storage grant. Exported/local copies are plain JSON; see [security boundaries](SECURITY.md).
- Test revoked permissions, invalid/truncated files, newer folder contents, restore rollback and device-owned settings. See [local backup tests](src/lib/localBackup.test.ts), [backup tests](src/lib/backup.test.ts) and [build/device checks](BUILD.md).

## Current reading guide

Maintained through **25 October 2026**; fresh verification is in the [repository re-audit](docs/reports/REPOSITORY_REAUDIT_2026_10_25.md). Folder selection scans existing files before writing. Restore replaces local records rather than merging them. A private safety snapshot captures pre-restore data; its own timestamp describes what it contains, not the latest folder backup.

Implementation: [src/lib/backup.ts](src/lib/backup.ts) and [src/lib/localBackup.ts](src/lib/localBackup.ts). Tests generally live beside these modules; use the [architecture and logic guide](docs/ARCHITECTURE.md) to find related flows.

This document preserves earlier findings and validation. Statements inside the historical record describe that revision, including old layouts, build status and test counts. They are not new verification results. See the [documentation index](docs/INDEX.md), [data model](DATA_MODEL.md), [backup guide](BACKUP.md) and [build guide](BUILD.md) for current contracts.

<details>
<summary>Historical findings, implementation and validation</summary>

## What leaves the device

By default: **nothing**. Yume's database lives entirely in local SQLite on the phone. The only way data leaves the device is if you explicitly export a JSON, PDF or Excel (.xlsx) file, or point Yume at a backup folder, and share/save it yourself. There is no cloud account, no server, and no network call anywhere in the backup path.

## Local export / restore

From **Settings → Backup & Restore**:

- **Export full backup (JSON)** — every table, serialized, shareable via any app (email, a cloud drive, a file manager). This is the complete source of truth for a restore.
- **Reports & exports** — a separate page (Backup & Restore › Reports & exports) for one **month**, one **year** or **all time**; only periods that have entries are offered, with a line saying how many entries and how much spending they hold. Choose a format:
  - **PDF report** — A4 pages built on the phone in Yume's colours with the embedded Fredoka and Archivo fonts: a cover with money in, spent, net, daily average, busiest day and no-spend days (and the change against the period before), where it went with shares, a day-by-day (or month-by-month) chart, weekday pattern, biggest spends, most-repeated notes, accounts, income sources, a month table for a year or all time, category and subcategory detail, loans, friends and family, then every entry grouped by day. Pages and numbering ("Page 2 of 6") are laid out by Yume itself because Android's PDF maker ignores CSS page margins. A period is limited to 4,000 entries; a longer one asks for a shorter period or Excel.
  - **Excel (.xlsx)** — a styled workbook for the same period: Summary, Transactions (real dates, Money in / Money out / Transfer columns that each carry a live SUBTOTAL, Category and Subcategory split, AutoFilter), Accounts, Categories with each one's share, Months (year or all time), Loans, and Friends & Family. Refunds are negative Money out, so that column adds up to spending as everywhere in the app. Balances, loans and people are as they stand today.
    Totals count the default currency only; other currencies' entries are listed in their own currency and never added in. With app lock on, the phone's unlock is asked before anything is created, and the file is deleted from the app's cache once the share sheet closes.
- **Restore from file** — pick a previously exported JSON file; this **replaces all current data** after the restore preview (see _Restore safety_).

On a new phone, the first onboarding page has **I have a Yume backup**: pick the file, check the same preview, and Yume restores it and skips the rest of setup.

## Local folder backup

From the same screen, **Choose folder** grants Yume write access to one folder on the device (via the Storage Access Framework). Once set:

- Yume writes a fresh backup file into that folder automatically, on the schedule you pick (daily / weekly / monthly), checked whenever the app is opened or comes back to the foreground. Daily means once per calendar day. This is an app-open check, not a true OS background job — if you don't open the app for several days, backup resumes the next time you do.
- **Backup now** triggers it manually any time.
- The screen lists valid backups by their exported time. Reopening the screen can reuse summaries when the provider reports the same file size and modification time. Manual and automatic backups inspect fresh contents before replacing files, and restore reads the selected file again. Manual and automatic writes run one at a time, including their folder checks and saved status updates. Selecting a folder with existing data offers a restore preview, and starting backups in that folder preserves the existing files.
- Recurring entries are caught up before an automatic backup is taken. Overlapping app-resume jobs share one run.
- **Forget folder** revokes the access grant; no further automatic backups run until you pick a folder again.

The relevant code is `src/lib/localBackup.ts` (`runLocalBackupIfDue`, `writeLocalBackupNow`, `listLocalBackups`, `readLocalBackup`). Backup files are named `yume-backup-<date>.json`.

## Restore safety

Restoring **replaces every table**. Before doing this, every restore path (a file, a folder backup, onboarding) shows a preview: what's in the backup (entries and the latest one's date, accounts, loans) next to what's on the phone now, and how many entries saved after the backup was made would be lost (`src/features/backup/RestorePreviewSheet.tsx`). The restore itself runs inside a single database transaction — if it fails partway through, nothing is left half-restored. Before anything is replaced, the file is checked: a damaged file, invalid calendar dates or fractional minor-unit amounts, or one whose records point at data missing from it (e.g. transactions for an account that isn't in the file), is rejected with the current data untouched. Settings that belong to this phone rather than the data — the chosen backup folder, the last-backup status, and the app lock — keep their current values instead of the backup's. Loan due reminders, the daily/weekly reminders and home-screen widgets are re-synced to the restored data. Cached settings are re-primed via `resetSettingsCache()` and the app returns to Home so every tab reloads the restored data.

### Undoing a restore (the safety copy)

Before a restore replaces anything, Yume saves the current data as a **safety copy**: one file in the app's own private storage (`yume-safety-copy.json` in the app's documents folder — never the backup folder, never shared, removed with the app). "Restore complete" then offers **Undo restore**, and while a copy exists the Backup & Restore screen shows **Saved recovery snapshot**, its saved date and contents, and **Put back**. A retained copy can come from an earlier restore; the screen does not claim it always reverses the latest one. Undo is itself a restore, so it keeps a copy of what it replaces — the user can go back and forth without losing either version.

Only the latest copy is kept. The app writes a pending file first and records its ID in the same SQLite transaction that restores the data. If the app closes before promoting the file, it can still offer Undo from that pending copy when reopened. A failed restore leaves the existing data and recovery copy available. Imported backups containing cross-currency transfers or repeating transfers are rejected before replacing the data. Undo can put back legacy transfers that were already on the phone. If a previous pending file is unreadable or a new copy can't be saved, the app waits for explicit confirmation before restoring anyway. This keeps any older recovery copy but creates no Undo for the new restore. See `src/lib/safetyCopy.ts`.

If the committed pending recovery file is temporarily unreadable, Backup & restore shows that the recovery snapshot is unavailable. Undo becomes available again when the app can read the file.

</details>

## Shared goal reservations

Backup format 4 introduced support for goal reservations, expected refunds, receipt links and annual-bill goal links. Format-1, format-2 and format-3 backups remain readable; missing planner tables restore as empty, and missing reservation fields default to zero. Earlier app versions reject newer formats rather than silently losing data. Invalid reservation modes, negative/fractional amounts, missing linked accounts and combined whole-account tracking are rejected before replacement. Refund receipts must match the purchase category/currency and cannot exceed the expectation; annual preparation requires a yearly expense and a reservation goal in the same currency. A valid snapshot may contain a shortfall after a withdrawal; reservations remain intact and the app shows the shortfall.

Format 5 adds an investment's kind (`accounts.investment_kind`), the account its money normally comes from (`accounts.funding_account_id`) and the recurring rule that posted an entry (`transactions.rule_id`). Older backups restore with those empty; an earlier app version refuses a format-5 file.

Format 4 also preserves goal activity and one-off recurring overrides, including confirm-first recording. Older backups restore with empty goal history and automatic recurring recording. Historical goal activity is not reconstructed.

Format 7 adds wishlist details, reservations, price history, manual order, reminder dates and purchase links. Earlier backups open with an empty Wishlist. Older app releases cannot read format 7.

Format 6 adds a credit card's minimum due (`accounts.min_due_bp`, `accounts.min_due_floor_minor`) and, for a tracked investment, the units held (`accounts.units`) and a deposit's or provident fund's maturity date (`accounts.maturity_date`; its yearly rate is the existing `interest_rate_annual_bp`). Older backups restore with those empty; an earlier app version refuses a format-6 file.
