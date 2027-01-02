# Release device acceptance

## Approved Home implementation — 5 November 2026

Use a candidate containing the [approved Home refinement](reports/HOME_REFINEMENT_2026_11_05.md). The approved screenshots are browser prototypes, not native-device acceptance evidence.

| Area                        | Action                                                                                         | Expected result                                                                                                                                      | Actual/status |
| --------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Home identity and hierarchy | Compare the candidate with the approved second concept in each selected theme                  | Familiar cream/pastel identity, larger available amount, visible calculation action, chart inside the card, account carousel and existing navigation | Not run       |
| Exact values and privacy    | Browse month/year, shortfall and refund-heavy periods; hide savings; expand calculations       | Figures agree with the ledger and current privacy rules; full legend amounts remain readable and hidden values are not announced                     | Not run       |
| Large text and amounts      | Use 200% text, narrow display settings, long account names and large balances                  | Header and card reflow, allowance stays readable, legend wraps, accounts scroll and actions remain reachable                                         | Not run       |
| Gestures and motion         | Rapidly change periods, scroll vertically, select bars, refresh and repeat with reduced motion | Existing period guards hold, bars reveal exact values, no cascading entrance or blocked taps, static reduced-motion path works                       | Not run       |

## UI/UX follow-up — 5 November 2026

Use a build containing the [UI/UX follow-up](reports/UX_ENHANCEMENT_PLAN_2026_11_05.md). Component tests and JavaScript export do not replace these checks.

| Area             | Action                                                                                                                           | Expected result                                                                                                                   | Actual/status |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| First-use setup  | Open Profile without active accounts and Savings goals without active goals; open and cancel each setup form                     | Direct setup actions are readable and reachable; cancelling creates no records                                                    | Not run       |
| Reports recovery | Open a period with only income, then a period with no entries; use the empty Overview action                                     | Breakdown or Trends opens in place and retains the selected period                                                                | Not run       |
| Custom range     | Select a start/end, reverse the dates, select one day twice and use a quick pick; repeat with TalkBack                           | Instruction stays visible above the calendar, explains the next selection and announces changes; disabled Next month is announced | Not run       |
| Search recovery  | Enter a long query, clear it while results load, type again and close search; repeat with keyboard, 200% text and reduced motion | Clear remains reachable, keeps search open and does not show old results; keyboard and text stay usable                           | Not run       |

## Reported startup issues — 25 October 2026

Use a newly built APK containing the [startup corrections](reports/STARTUP_FIXES_2026_10_25.md), not an older binary with updated JavaScript.

| Area                  | Action                                                                                                                           | Expected result                                                                                                                    | Actual/status |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| First install         | On a disposable install, use three-button navigation; finish every onboarding step, open/close the name keyboard and balance pad | Next, Get started and the restore link remain above navigation controls; the number pad adds its bottom inset once                 | Not run       |
| Gesture navigation    | Repeat setup with gestures, small screen and enlarged text                                                                       | Bottom actions stay reachable with the gesture area reserved                                                                       | Not run       |
| Theme icon and launch | Enable matching, choose each theme, background, then warm/cold open from its icon; force-stop and reboot; turn matching off      | Launcher and launch-screen artwork follow the selected icon without the fixed original flash; default returns when matching is off | Not run       |
| Other entry points    | Open from widgets, shortcuts and notifications after switching the icon; test an upgrade with a theme already selected           | MainActivity remains usable; launch branding and navigation remain coherent                                                        | Not run       |

## Repository re-audit acceptance — 25 October 2026

Use a candidate containing the [repository re-audit](reports/REPOSITORY_REAUDIT_2026_10_25.md). Automated checks below do not measure frame pacing or native file-provider behavior.

| Area          | Action                                                                                                                            | Expected result                                                                                                                               | Actual/status |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Motion        | Open Home, budgets, goals and Reports; change values, switch periods and revisit; repeat with reduced motion                      | Existing design stays intact; percentage/cash-flow bars draw without blocking scroll, revisits stay still, reduced motion settles immediately | Not run       |
| Picker size   | On a disposable installation, select an oversized non-backup through a provider that omits picker metadata                        | Onboarding and Backup reject it before reading its contents; current data remains intact                                                      | Not run       |
| Clock changes | On a test phone, finish a picker, background, move clock backwards and reopen; repeat Quick Add and widget refresh after an entry | Lock grace does not extend; Quick Add remains usable; widgets obtain fresh totals                                                             | Not run       |
| Search        | In a copied ledger with a 29 February 2024 entry, search `29 feb` with the test phone date in 2025                                | Activity resolves the previous leap day; ordinary invalid dates remain text searches                                                          | Not run       |

Use the new candidate containing notification delivery diagnostics and lifecycle fixes. Build 10 contains native privacy hardening but does not contain those notification follow-ups. Test on copied data or a spare device; preserve an independent backup before any restore. Do not change the phone clock or clear your real app data for these checks.

Record: APK/build ___; phone/model ___; Android ___; launcher ___; date ___; tester ___ .

## App audit acceptance — 25 October 2026

Use a candidate containing [this audit's corrections](reports/FULL_APP_AUDIT_2026_10_25.md). All rows below remain unperformed on a phone.

| Area                    | Action                                                                                                                       | Expected result                                                                                                           | Actual/status |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------- |
| First-run setup         | On a fresh test install, tap Get started rapidly and try Back during setup                                                   | One copy of each chosen account; setup does not navigate away mid-write                                                   | Not run       |
| Restored loan statuses  | Restore copied data with a defaulted loan and an overdue installment; review Home, Plan, purchase check, Loans and reminders | Unpaid obligations remain included; earliest unpaid is next; rate change/prepayment leaves one row per installment number | Not run       |
| Investment value        | Edit units and value, save, reopen and verify both                                                                           | One coherent saved update; both retained together; no duplicate save from rapid taps                                      | Not run       |
| Category navigation     | Step periods quickly, navigate to a parent, toggle privacy and repeat with TalkBack                                          | No old amount under a new period/category or privacy state; loading and errors are understandable                         | Not run       |
| Backup restore recovery | On copied data, restore from a folder and verify completion, current settings and available recovery copy                    | Successful data restore remains reported as complete; folder-setting failure, if encountered, is reported separately      | Not run       |
| Theme icon setting      | Open Appearance; enable/cancel/disable Match the app icon; background and reopen                                             | Correct persisted switch, one save at a time, usable error/retry and expected launcher icon                               | Not run       |

## Related sheet navigation — 21 October 2026

Use a candidate containing the [persistent sheet flow](reports/SHEET_FLOW_REVIEW_2026_10_21.md). The earlier APK `7c761af` does not contain this correction.

| Area                    | Action                                                                       | Expected result                                                                                                            | Actual/status |
| ----------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Loan subtask            | Plan → Debt → loan → EMI account; choose/cancel, reopen and save             | One bottom-sheet window stays open at the same position; Back returns to that loan; only Save changes the account          | Not run       |
| Other loan tasks        | Open asset, rate, prepayment and EMI recording                               | Same sheet frame and theme; correct parent returns; saving blocks Back                                                     | Not run       |
| Goal and budget         | Open overview → edit; goal editor → reservation; budget → Edit limit         | Parent draft and scroll position survive Back; child actions stay inside the same sheet                                    | Not run       |
| Account and recurring   | Account → update value; entry → make recurring; recurring → next occurrence  | No detached centered popup or page flash; the labelled Back action returns to the expected parent                          | Not run       |
| Input and accessibility | Repeat with keyboard, amount pad, enlarged text, TalkBack and reduced motion | Actions stay above navigation/keyboard; hidden parent cannot receive touch or focus; no duplicate native opening animation | Not run       |

## General release checks

| Area                        | Action                                                                                               | Expected result                                                                                                                                                                 | Actual/status |
| --------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Upgrade                     | Install over the current app, open Home/Activity/Plan/Reports                                        | Existing balances, entries, loans, goals and settings remain; no unwanted onboarding                                                                                            | Not run       |
| Fresh install               | Use a spare device/install without prior data                                                        | Onboarding finishes; an account can be created and first entry saved                                                                                                            | Not run       |
| Permission/channel          | Notifications → Delivery check; test permission and reminder category separately                     | Correct blocked status; permission prompt works; a denied test is not reported as sent                                                                                          | Not run       |
| Immediate notification      | Tap Test notification, open notification tray and tap the notification                               | Amount-free Yume test appears and opens Add; tray visibility matters even when sound/head-up is off                                                                             | Not run       |
| Timed evening reminder      | On a day with no manual entry, enable an upcoming Evening slot; background without force-stop        | Logging nudge appears around that slot. Android inexact alarm/battery policy can delay it; record actual delay                                                                  | Not run       |
| Daily/conditional reminders | Enable Morning without anything due; also test a due EMI/alert; log today before Evening        | Morning sends nothing on a day with nothing due; a due EMI/bill/refund/alert arrives in the Morning slot. Evening log-only nudge is absent after logging. At most one merged notification per slot | Not run       |
| Renewal/change              | Background/resume; change times; edit/delete/undo a today's entry; tap Rebuild reminders             | Scheduling status stays usable and follows the latest enabled times/data, with errors surfaced                                                                                  | Not run       |
| Notification restrictions   | Test with battery saver/restrictions and DND, then normal settings                                   | Record delivery/tray/sound differences; no assumption that app permission alone guarantees alarms                                                                               | Not run       |
| Lock                        | Enable, cancel unlock, unlock with PIN/biometric, leave >1 minute, return                            | Cancellation stays locked; correct authentication unlocks; return relocks; no private app-switcher preview                                                                      | Not run       |
| Widgets                     | Add all five, toggle hide-values, record a transaction, resize, reboot; test default launcher change | All render/update/open correct routes; hidden values remain hidden. Non-default/custom widget hosts are not automatically supported                                             | Not run       |
| Transaction integrity       | In a test account add ₹100 expense, edit to ₹150, delete, undo                                       | One saved entry; balance/spending change by exact expected amounts; undo restores the same entry                                                                                | Not run       |
| Transfers/refunds           | Transfer between test accounts, record a refund, try incompatible currencies                         | Transfer preserves combined money; refund lowers spend and increases receiving balance once; cross-currency transfer is rejected                                                | Not run       |
| Loan/people/goal            | Pay/undo an EMI, settle with/without an account, add/release a reservation                           | Loan schedule/ledger agree; balance-only settlement creates no account entry; reservation does not change account balance                                                       | Not run       |
| Restore success             | Export a copied test dataset, alter it, restore then put back the recovery copy                      | Counts/balances/links match each snapshot; status identifies the actual saved recovery data                                                                                     | Not run       |
| Restore failures            | Invalid/newer-format JSON, revoked folder access, insufficient storage on a test device              | Clear failure; original data preserved. No overwriting a newer folder backup without review                                                                                     | Not run       |
| Native UI                   | Add calculator/keyboard, calendar, Reports detail, Loans/Recurring/Goals; enlarged text/long names   | Scroll reaches every action; pinned controls stay clear of keyboard/nav; no clipping or empty sheets                                                                            | Not run       |
| Performance/accessibility   | Realistic dataset, repeated scrolling/tab changes, reduced motion, screen reader                     | Record visible stalls and measured frame behavior if available; controls are reachable and labels useful                                                                        | Not run       |

Technical gates separate from this manual checklist: inspect final APK/AAB permissions and provider, signing continuity and manifest; confirm unrelated-app widget-image denial with a technical harness when available; validate production AAB/native libraries and store declarations. Source checks are not a substitute for device presentation/delivery. Report failures with the build, phone/OS, exact steps and expected versus actual result; do not mark an unperformed check passed.

## Current cleanup acceptance — 21 October 2026

These remain **not run on a phone**. ADB was unavailable on PATH and at the standard local SDK location during the recheck. Use a candidate built from the current uncommitted changes and copied test data. The [cleanup recheck](reports/CLEANUP_RECHECK_2026_10_21.md) records automated results separately.

| Area                       | Action                                                                                                                  | Expected result                                                                                                   | Actual/status |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------- |
| Daily allowance            | With a saved daily goal, record an expense, a refund and a transfer in test accounts; background/resume                 | Expenses lower today's remaining allowance; refunds/transfers do not refill or consume it; Home updates on return | Not run       |
| Calendar refresh           | Leave the app open across a natural local midnight, or resume it the following day                                      | Today/date labels and allowance update from the device calendar; no stale previous-day chart selection            | Not run       |
| Themes and motion          | Try all theme packs, select different chart bars, reselect the same bar and enable reduced motion                       | Selected bars/controls follow the chosen palette, exact amounts remain available and reduced motion is respected  | Not run       |
| Entry recovery             | Leave a new unsaved entry, reopen Add, resume it, then save once                                                        | Draft date/fields remain reviewable; save creates one intended entry; no payment-method field or filter appears   | Not run       |
| Accessibility and keyboard | Use enlarged text and TalkBack on Plan tabs, buttons and sheets; open/close the keyboard                                | Selected/disabled states are announced; actions stay reachable; switch thumbs and focused controls remain aligned | Not run       |
| Confirmation actions       | On copied data, rapidly confirm/cancel a popup; confirm an overdue recurring change and try another action while saving | Each popup acts once; replacement notices remain open; recurring save/delete/pause cannot overlap                 | Not run       |
| Account currency           | Open account setup, select a foreign currency immediately; close/reopen and create a separate test account              | The selected currency is saved; a lookup from an earlier opening cannot overwrite the new form                    | Not run       |

## Goals and budgets acceptance — 21 October 2026

Use a new candidate containing the [goals/budgets changes](reports/GOALS_BUDGETS_FLOW_REVIEW_2026_10_21.md) and copied data. Automated checks do not close native acceptance.

| Area                  | Action                                                                                        | Expected result                                                                                                                    | Actual/status |
| --------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Navigation            | Open a budget/goal from Home, Plan and its dedicated list; edit and cancel                    | Overview first; familiar themed sheets; correct return path                                                                        | Not run       |
| Goal modes            | Create manual, followed-account and reservation goals; add/withdraw, reserve/release/move     | Correct progress; manual/reservation actions do not create transfers; only available followed accounts can Move money              | Not run       |
| Drafts                | Edit a goal name, open reservation management, cancel and then complete a money action        | Draft survives both returns; progress refreshes; unsaved edits are not silently applied                                            | Not run       |
| Submission            | Tap Save/money actions rapidly; delay/fail writes and refreshes in a test build               | One intended write; failed writes can retry; refresh failure reports saved status                                                  | Not run       |
| Privacy               | Toggle hidden savings during completion and open budgets with sensitive category families     | No completion/letter leak; acknowledgement is retryable; private budget families are absent from new choices                       | Not run       |
| Budget amounts        | Add parent/child limits, expense/refund entries, rollover and continuation                    | Aggregates count nested budgets once; individual warnings remain; only spending/refunds fill recent entries                        | Not run       |
| Archive and undo      | Archive/unarchive goals, release an archived reservation, delete/undo an empty goal or budget | History and account money stay intact; archived manual progress cannot change; Undo refreshes the view                             | Not run       |
| Date, theme and input | Natural midnight/resume, selected theme packs, enlarged text, TalkBack and reduced motion     | Month/pace update from the device calendar; no stale day; readable controls, reachable actions and smooth native sheet transitions | Not run       |

## Add transaction acceptance — 21 October 2026

Use a new candidate containing the [Add-flow changes](reports/ADD_TRANSACTION_FLOW_REVIEW_2026_10_21.md) and copied data. Renderer tests and a JavaScript export do not close native checks.

| Area                     | Action                                                                                         | Expected result                                                                                   | Actual/status |
| ------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------- |
| Entry modes              | Save an expense, income, transfer, friend entry and refund                                     | Correct account movement and filing; no payment-method field                                      | Not run       |
| Pad and popups           | Enter a sum; open account/date/label controls; use keyboard, large text and TalkBack           | Controls remain reachable and theme-consistent; selected values return correctly                  | Not run       |
| Submission               | Rapidly tap Save/Add more, confirm a duplicate, retry a failed save                            | One intended write; busy feedback; only unsaved batch rows remain retryable                       | Not run       |
| Edit protection          | Change transfer destination, refund status, split total and split allocations; leave or revert | Changes prompt before leaving; unchanged/reverted entries do not                                  | Not run       |
| Split loading/navigation | Interrupt an initial load in a test build; retry; use Split Done twice and cancel/back         | No partial edit can save; retry loads the whole split; one return; cancelled work stays unapplied | Not run       |
| Delete and refresh       | Delete/undo an edited entry or split; attempt Save during delayed deletion in a test build     | No overlapping writes; Home/Activity refresh; no extra discard prompt or stale navigation         | Not run       |
| Motion and themes        | Use selected theme packs and reduced motion while saving                                       | Existing colors remain; normal completion is brief; reduced motion skips the delay                | Not run       |

## Loan-flow acceptance — 21 October 2026

Use copied test data and a candidate containing the [loan-flow changes](reports/LOAN_FLOW_REVIEW_2026_10_21.md). Automated tests do not close these native checks.

| Area                | Action                                                                                                          | Expected result                                                                                                                 | Actual/status |
| ------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Payment and receipt | Record a borrowed EMI and a lent repayment, including one overdue; choose an earlier actual date once           | Today is the default; due and actual dates are distinct; borrowed money leaves the account and lent repayment arrives           | Not run       |
| Completion and undo | Record the final EMI, double-tap once, then use undo on copied data                                             | Confirmation stays on the recorded EMI, one entry is created, correct loan returns and undo restores its state                  | Not run       |
| Entry points        | Open Home/Plan Pay and loan reminders, close, then open another loan request                                    | Correct loan/EMI opens each time; closed loans are reviewable; missing loans explain the unavailable link                       | Not run       |
| Sheet return        | Open account, asset, prepayment and rate sheets; use Back, keyboard and enlarged text on a narrow phone         | One visible modal, reachable pinned actions, readable figures and correct return to the same loan                               | Not run       |
| Setup and schedule  | Switch borrowed/lent and new/existing modes; review actual paid-date history and a copied incomplete schedule   | Hidden fields do not block or change unrelated modes; incomplete payoff stays explicit; history distinguishes real entries      | Not run       |
| Theme and motion    | Use selected theme packs and reduced motion; record one EMI and navigate away during a test-build delayed write | Existing palette is retained; one success haptic; no stale sheet navigation or delayed completion animation with reduced motion | Not run       |

Optional attention topics (not yet device-verified): enable Recurring expense heads-up and Refund follow-ups separately. On copied test data, verify a next-day expense rule and dated pending refund; pause/delete the rule and close/receive/undo the refund, confirming the schedule refreshes. Verify both off, both slots off, privacy on, an ended rule, an undated refund and a fully received refund. At most one merged notification may occupy each slot. Check separate morning/evening counts and confirm tap routes to Recurring or Plan. These checks require a new candidate containing the optional topics.

24 October notification audit additions (all **Not run** on a phone):

The [24 October repository audit](reports/CODE_AUDIT_2026_10_24.md) also needs phone acceptance for Investments/Exports refresh error and Retry layout, export period selection after a copied-data restore, PDF/Excel sharing, and the investment chart with a large copied ledger. These remain **Not run**; desktop timings and component tests do not close them.

- Deny app permission or block the reminder category, then hide sensitive amounts and rebuild. Re-enable delivery in phone Settings; the page must refresh its status on return, and old private payloads must not reappear.
- With phone permission disabled, change a reminder time. Verify the choice remains saved after reopening the page and the failed rebuild is surfaced rather than claiming readiness. The automated harness separately covers rejected same-ID replacement and cleanup.
- Receive a Morning EMI/bill/refund, reopen Yume after Morning, and confirm the same topic is absent from Evening. Its next overdue day/separate three-day refund follow-up must remain eligible.
- With battery restrictions delaying an accepted request, reopen before it appears. A still-pending request must remain eligible for the next configured slot; log the actual OS behavior and delay.
- Keep a spending alert unscheduled through its first intended time, then allow delivery before its three-day expiry. Rebuild and verify it can reach the next slot. Also restore a copied backup on a spare install and confirm source-phone scheduling markers do not suppress it.
- Change several settings quickly, including while a permission prompt is open. Verify the last intended choice and selected times after reopening the page. Test its error/retry and enlarged-text layout on the candidate build.

## Android release frame pacing

Pending device run. Use a signed release with a representative ledger and record device, refresh rate and build. Warm up each route first. Run `adb shell dumpsys gfxinfo com.yume.app reset` before each scenario and `adb shell dumpsys gfxinfo com.yume.app framestats` afterwards. Compare janky frames and 95th percentile frame time with the previous release on the same phone. Repeat three times.

- Open Activity from Home and go Back rapidly, and open it from You and from Reports (Back returns there, with the Android button too). Immediately scroll a long Activity list.
- Open and close the month calendar, Closed loans and Settled friends ten times each. Reverse halfway through. Check for lost taps, gaps and jumps.
- Scroll Profile and Garden while opening and dismissing the amount pad and keyboard. Verify that the header follows the list, the focused field remains visible and sheets dismiss without a second jump.
- Save an expense with reminders enabled. Check for a single entry and a responsive return to the previous screen. Repeat with reduced motion.

### Screen-by-screen interaction checks

These are device checks to run on a release build. All are pending. For each screen, try a quick tap, a second tap before the animation ends, a drag away to cancel, and enlarged text. Repeat with reduced motion. An action should run once per successful tap. Selection should remain visible without motion.

| Screen | Interaction to verify |
| --- | --- |
| Home | Press Expense, Income and Transfer. Each shortcut should move as a whole without dimming its label separately. |
| Activity | Alternate Week and Month, then tap All, Spent, Income and Transfers. Check highlight width and the stacked header. |
| Add transaction | Change type and open the amount pad. Make sure the selected type and the form agree. |
| Chat entry | Change type on the summary. A repeat tap should keep the draft intact. |
| Split | Select each amount, add a part and open its category picker. Check that the keypad follows focus. |
| Budgets | Tap a budget, hold it, then use its menu. The menu should never also open the row. |
| Goals | Tap a goal, then its contribution or transfer button. Check that the two actions stay separate. |
| Loans | Open a loan and try the payment button. Expand Closed and reverse halfway. |
| Schedule | Alternate Money out and Money in. Check remembered dates and rule switches. |
| Categories | Switch kinds, clear search and open the archive. Check long names. |
| Category detail | Use the parent link, budget action and Activity link. Check navigation returns to the right category. |
| Investments | Turn the ring by tapping slices, open a holding, then press Back. The list should return where it was, and the ring should move smoothly. |
| Friends | Tap open and settled people. Expand and collapse Settled while scrolled near the bottom. |
| Reports | Change report and trend tabs, grouping and comparison. Repeated taps should leave the view stable. |
| You and Settings | Switch sections, expand currency and About, then focus a field. Verify header and keyboard movement together. |
| Garden | Edit the daily goal while scrolled down. Check pad clearance and dismissal. |
| Needs you | Expand and collapse dismissed reminders. Closed actions should stop accepting touches immediately. |
| Notification settings | Open and close delivery checks. Check the rows below move with the panel. |
| Backup | Switch frequency and cancel folder selection. Confirm repeat taps do not schedule extra writes. |
| Export | Change period and file type. Cancel sharing and verify the button recovers. |
| Recently Deleted | Switch between All and Leaving soon. Tapping the active filter should retain pagination. |
| Tidy up | Check the paired actions on disposable entries. Busy controls should ignore additional taps. |

## Wishlist on Android

Pending on a native build with incoming sharing enabled.

- Share a product page while Yume is closed, open and locked. Unlock if prompted. Verify one editable draft, cancel it, then share again. Confirm no item or expense was saved on cancel.
- Set a reminder for the next enabled notification time. Check that the notification hides item details and opens Wishlist. Verify cancellation after purchase or removal.
- With large text and reduced motion enabled, switch between goals and wishes, edit a price, expand history and reorder with arrows. Repeat with normal motion and a long press. Check that scrolling resumes on release and cancellation.
- Reserve money from an account shared with a savings goal. Link an existing purchase, then verify one expense, released funds and the correct account balance.

## Goals, compact tiles (23 December 2026)

- Open Goals with a few dated and undated goals: names, amounts and notes stay on one line, in light and dark, on a narrow phone and with large text.
- Tap the amount on a large tile, add it, and check that the level rises, the top card's figure drops by the same amount and the tile moves down.
- Hold a small tile: it opens adding money, and a followed goal opens a transfer.
- Change a goal's icon and colour, close the app and open it again.
- Upgrade over the current app: every goal has an icon and a colour, and its money and history are unchanged.
- In the wishlist, set the rest of a wish aside, then press Undo.
