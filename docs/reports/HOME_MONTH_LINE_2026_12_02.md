# Home: one figure, one month line, one job — 2 December 2026

The Home redesign agreed in a design review: each tab does one job and nothing appears on two of them. Home answers
"what can I spend, and what needs me now"; Upcoming lives in Plan, entries in Activity, account tiles in Profile.

## What Home shows

1. **Header, one pinned row.** Yume's mark (scrolls to the top), the period picker, a ready Wrap, the bell with the
   count of what needs you, the profile. No greeting; a hairline appears once the page scrolls under it.
2. **Month card, no box.** The balance label and a large light figure; tapping it (or How it adds up) opens the same
   sum as before (income, carried over, spent, saved, left to spend, still to pay, left after bills, the forecast and
   ready recaps). Today's allowance stays (what is left today, today's spend, about ₹X a day for N days).
3. **Pace and goal lines.** "₹X ahead of an even pace" / "₹X under an even pace" for the current month from the 5th
   (`paceGap`: what went out against an even share of what the month has to spend), and, with a daily goal set, today
   held against it ("₹X left of your daily goal", "₹X over your daily goal", "A big day, well past your daily goal").
4. **Month line.** The month's running total from the 1st (`buildMonthCurve`), a dashed even-pace line to what the
   month has to spend, a dotted forecast to month end (`monthPace`, current month from the 5th) and the coral today dot.
   A finger resting on it shows that day: date, that day's spending, the total so far (a drag stays the page's). A past month runs to its last
   day with no today dot or forecast; a year shows Insights instead of a line.
5. **Quick entry.** Expense, Income, Transfer as three soft pills.
6. **Accounts line.** In hand (bank, cash, wallet in the default currency) and how many accounts. Tapping it opens
   the account tiles in place; a tile opens the account's summary sheet; Manage accounts opens Profile.
7. **Needs you.** The two most pressing items of the bell's list with their one action; See all opens Alerts.

## What moved, and where it still is

| Was on Home | Now |
| --- | --- |
| Upcoming list (payments with Pay, budgets, goals, refunds) | Plan › Overview (Next payments) and Plan › Upcoming |
| Recent activity | Activity |
| Account tiles and their summary sheet | Behind the accounts line (same tiles, same summary sheet) |
| Spent / Saved / Bills left legend and its shares | The How it adds up sum, with the spent share and what Saved means |
| Last-seven-days bars and By week view | The month line (any day by touch); Activity's own chart; Reports |
| The daily limit explanation (under the bars) | The How it adds up sum, with a daily goal set |

Removed code: `HomeComingUp`, `HomeRecentActivity`, `HomeRefunds`, `UpcomingRow`, `comingUp.ts`, `upcomingItems.ts`,
`useOpenRefund`, `recentActivity.ts`, `HeroLegend`, `SpendBars`, `spendBarData.ts`, with their tests. `useHomeData` no
longer reads loans, recurring rules, card cycles, budgets, goals or refunds; it keeps the Needs you items instead of
only their count. Alerts and Home open an item through the one shared `openNeedsYouItem`.

## Validation at this revision

`npx tsc --noEmit`, `npx eslint .`, `npx prettier --check .` clean; the full Jest suite passes. New and rewritten tests:
`monthCurve.test.ts`, `ThisMonthHero.test.tsx` (money rules kept, legend tests replaced by the sum and the month line),
`HomeMotion.test.tsx` (month line scrub), `HomeHeader.test.tsx`, `HomeAccounts.test.tsx`, `HomeScreen.test.tsx` and
the Home parts of `screens.smoke.test.tsx`. Not checked on a device: native rendering of the SVG line, the scrub
gesture inside the page's scroll view, and frame pacing. Those belong in
[release device acceptance](../RELEASE_DEVICE_CHECKS.md).

## Follow-up audit (same day)

An audit of every removed feature found one real loss: Profile opens an account's edit form, not the summary sheet,
so the summary (month flow, recent entries, card bill and Pay, Add charge, Invest/Withdraw, See all) had become
unreachable for everyday accounts. The tiles came back behind the accounts line (`HomeAccountStrip`, with the old tile
tests), and the daily limit explanation and the legend's shares moved into the sum. Known, accepted differences: no
greeting or date line; Home no longer links to Activity scoped to a past month (Activity's own period control does).
