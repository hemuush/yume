# Activity: calendar, week columns and a day at a time (4 Dec 2026)

Behaviour and ownership are in [ARCHITECTURE.md](../ARCHITECTURE.md); this records what changed and what was checked.

- **Hero.** `ActivityHero` replaces the Spent card (`ActivitySummaryStrip`, removed): the figure, the comparison with the period before, an Insights link, and the period's picture as its children. Colours are Home's (`homeInk`).
- **Month.** `ActivityCalendar` draws the month as circles tinted by `dailySpendMap` (expenses less refunds, a day never below zero, the netting the bars use). The picked day is solid, today is ringed in coral, days to come are plain. Amounts hidden: one flat tint, labels without amounts.
- **Week.** `ActivityWeekColumns`: seven tall columns, the busiest and picked day labelled, a dashed daily average, and Daily average, Biggest day and Top category (`weekFacts`).
- **A day at a time.** The list shows the picked day (today, else the latest day with spending). `ActivityDayBar` names it and opens the whole period; the list's day cards, reorder, swipe delete and notes are unchanged. A bar tapped in Insights picks its day (a month's bar picks the first day of its week with entries) instead of scrolling the list.
- **Not changed.** The header period pill and Week | Month switch, type chips and quick categories, filters, search, refunds banners, loading and empty states.

Checked: type check, lint, formatting; the new component and helper tests, the Activity and screen suites; browser renders of the week view and of the calendar (light and dark). The month view could not be loaded end to end in the browser harness (a month load never finished there, on the code before this change as well), so the calendar was rendered with sample data. Not checked on a device or a screen reader.
