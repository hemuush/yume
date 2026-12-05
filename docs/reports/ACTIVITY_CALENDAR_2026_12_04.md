# Activity: calendar, week columns and a day at a time (4 Dec 2026)

Behaviour and ownership are in [ARCHITECTURE.md](../ARCHITECTURE.md); this records what changed and what was checked.

- **Hero.** `ActivityHero` replaces the Spent card (`ActivitySummaryStrip`, removed): the figure, the comparison with the period before, an Insights link, and the period's picture as its children. Colours are Home's (`homeInk`).
- **Month.** `ActivityCalendar` draws the month as circles tinted by `dailySpendMap` (expenses less refunds, a day never below zero, the netting the bars use). The picked day is solid, today is ringed in coral, days to come are plain. Amounts hidden: one flat tint, labels without amounts.
- **Week.** `ActivityWeekColumns`: seven tall columns, the busiest and picked day labelled, a dashed daily average, and Daily average, Biggest day and Top category (`weekFacts`).
- **A day at a time.** The list shows the picked day (today, else the latest day with spending). `ActivityDayBar` names it and opens the whole period; the list's day cards, reorder, swipe delete and notes are unchanged. A bar tapped in Insights picks its day (a month's bar picks the first day of its week with entries) instead of scrolling the list.
- **Not changed.** The header period pill and Week | Month switch, type chips and quick categories, filters, search, refunds banners, loading and empty states.

Checked: type check, lint, formatting; the new component and helper tests, the Activity and screen suites; browser renders of the week view and of the calendar (light and dark). The month view could not be loaded end to end in the browser harness (a month load never finished there, on the code before this change as well), so the calendar was rendered with sample data. Not checked on a device or a screen reader.

## Follow-up, 5 Dec: compact, swipeable, polished

- The week became a compact strip (`ActivityWeekStrip`, about 80 dp instead of 330): each day is its initial, its date in a circle and a short bar; the facts are one line. The calendar's cells are 40 dp.
- `ActivityPager` (with `useSwipePager`) makes the period's picture follow the finger, with the neighbouring periods sliding in as dates only (their spending is not loaded until they are the period). It reuses the rules of Home's month-card drag: mostly-horizontal drags only, resistance past the newest period, 56 dp to step.
- `ActivityScopeHandle`: tap or drag the grey bar to swap month and week.
- Look: the sky wash on the page top, a 36 dp figure, the comparison as a small pill, Insights as an outlined pill, the picked day lifted with a shadow.
- The first day shown is today only when today has entries (a quiet today opened on an empty screen).
- Not done: swiping the entries list for the next or previous day. The rows already swipe sideways to delete, so a list-wide swipe would fight them.

Checked: type check, lint, formatting, the new and existing transactions and screen suites; browser renders of the week strip and calendar, and a mouse drag that moved the pager. A period load never finished in the browser harness (as before), so the settle after a step was not seen there. Not run on a device.
