# Home shortcuts and the Plan hub split into their own screens (5 December 2026)

Designed in an artifact first, then built.

- **Home.** `QuickIcons` is one card with eight shortcuts in two rows of four: Bills, Budgets, Goals, Loans / Invest, Friends (Friends & family, `/people`), Reports, What if. The Bills icon still counts what is due. Split is not a shortcut: it opens from Add.
- **You.** The link list (`YouLinks`) is gone; You is the profile, accounts and settings.
- **Plan hub.** `/budgets`, `/savings-goals`, `/loans` and `/investments` render their standalone workspaces (they already had a full-screen mode) instead of redirecting into Plan. The Plan screen is titled Bills and keeps two parts, Forecast (the 14-day runway, next payments, the monthly check) and Bills (Upcoming). Old links with `tab=money|debt|budgets|goals`, and the overview tiles, push the matching screen.
- **Still open.** Overview keeps its "Plan at a glance" tiles and "People & habit" block; the design proposed dropping them. Tests that asserted the four-tab hub were removed or updated. No device run: the JavaScript tests and type check only, not a phone.
