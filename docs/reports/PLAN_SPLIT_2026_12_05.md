# Home shortcuts and the Plan hub split into their own screens (5 December 2026)

Designed in an artifact first, then built.

- **Home.** `QuickIcons` is one card with eight shortcuts in two rows of four: Bills, Budgets, Goals, Loans / Invest, Friends (Friends & family, `/people`), Reports, What if. The Bills icon still counts what is due. Split is not a shortcut: it opens from Add.
- **You.** The link list (`YouLinks`) is gone; You is the profile, accounts and settings.
- **Plan hub.** `/budgets`, `/savings-goals`, `/loans` and `/investments` render their standalone workspaces (they already had a full-screen mode) instead of redirecting into Plan. The Plan screen is titled Bills and keeps two parts, Forecast (the 14-day runway, next payments, the monthly check) and Bills (Upcoming). Old links with `tab=money|debt|budgets|goals`, and the overview tiles, push the matching screen.
- **Left-overs, done.** The Plan at a glance tiles are removed (`planTiles` deleted). The monthly plan check moved to the top of the Forecast tab: it needs the plan's data (rules, budgets, goals, loans), which the standalone Budgets screen does not load. People & habit stays on Forecast because it is the only link to Garden.
- **Checks.** JavaScript tests and the type check only; no phone run. Tests that asserted the four-tab hub were removed or updated.
- **Plan removed, money screens restyled.** `/recurring` is now the Bills screen; `(tabs)/plan` redirects. Budgets, Goals, Loans and Friends & family lead with the washed card; Goals is a tile grid. Checked with JavaScript tests and the type check only, not on a phone; the artifact boards were rendered in the emulator before building.
- **Follow-up.** Budgets rows already draw the even-pace tick (`LimitMeter marker`), and these screens already share Home's page colour (`theme.colors.home.background` equals `theme.colors.background`), so neither needed a change. The Closed loans fold is now a white card row like Archived goals, and Friends & family avatars and amounts are 40 dp and 15.5 sp like the rest.
- **Bills is only the bills.** The Forecast tab (runway chart, monthly check, next-payments summary, People & habit) is removed with its components and tests; Suu's Garden moved to Settings on You. The schedule engine still builds the runway that Upcoming reads.
- **Compact pass.** Washed hero figures are 26 sp (was 32), their padding and radius are smaller, the Budgets ring is 72 dp, goal tiles use a 48 dp ring, Home's dial is 188 dp with 44 dp entry pills and 40 dp shortcut tiles, headers are 20 to 22 sp, and Activity's figure and calendar cells are smaller. A real render shows both shortcut rows above Home's tab bar.
- **Activity swipe.** The list itself steps the period: a right swipe anywhere goes back, a left swipe that starts off an entry row goes forward (on a row a left swipe is the delete drag).

