# The light look: one system for every screen (1 January 2027)

Behaviour and ownership are in [ARCHITECTURE.md](../ARCHITECTURE.md); this records what changed, why, and what was checked.

The sections, their order, the words and the sums are the ones the app already had. What changed is how they are drawn: the ruled, outlined look of 31 December 2026 gave way to white tiles on a pale sky page, in the two colours of the logo.

## The system

- **Tiles.** Every list, group of settings, chart and form field stands on a white tile with 22 dp corners and no outline (`tile()` in `screenStyles.ts`). Dark mode is the same drawing on graphite.
- **Two colours with a job each.** Sky marks what is picked; coral marks the one main action and today. Everything a drawing measures with is one blue (`data`). Green, red and amber appear only where they mean money in, money owed or over, and look here.
- **One of each control.** One pill switch, one chip, one yes/no row (`SwitchRow`), one row with a badge (`SettingsRow`, `IconBadge`), one small pill in a row, one link (`LINK`), one empty page (`EmptyState`), one load error (`ErrorNotice`).
- **One figure a screen**, regular weight, over one soft light, with up to three small facts under it (`FigureFacts`).
- **Thick rounded drawings.** Bars are capsules, a limit's bar stays blue until it is passed, calendar days carry a bead as large as what the day spent.

## Screen by screen

- **Home.** The month ring is drawn as the logo: white, filling with sky from the 1st to today, the coral dot in its round end, a bead for each day. The month's figures, links and the sum share one tile; the daily goal, Upcoming, each account and the eight shortcuts stand on tiles of their own. Income and Transfer have the same room round their words as Add expense.
- **Activity.** One tile holds the week or the calendar, where the money went, the average and Insights. Each day is a tile.
- **Reports.** The same capsules, calendar and rows as Activity. What changed names each category once, with its small bar under the amount; headings are evenly spaced on all three tabs.
- **Budgets, Goals, Loans, Investments, Friends & family, Scheduled, Categories.** One figure, then rows with a badge and a bar. A loan's and a goal's share is said at the end of its bar, so every row has the same lines. A wish's sheet is rows on a tile.
- **Garden.** The plants stand on a tile, on both faces of the card.
- **You, Settings, Notifications, Backup, Recently deleted, Tidy up, Export, Family sheet, onboarding, dialogs and sheets** use the same pieces. A dialog has at most one coral answer.
- **Home-screen widgets** keep their own look (`widgetTheme.ts`).

## Fixed on the way

- The investments chart stood at ₹0 until the day a holding was added in Yume, then jumped, when a value had been entered for an earlier date. `buildSeries` now counts a holding from its first dated value or transfer.
- A wish that was not archived could show a stray "0" in its sheet.
- In the dark, a category's badge was a darker hole in its tile. It is now as light as the app's own badge (`darkBadge`, checked for every colour offered).
- Arrange wishes ran to the edge of the screen.

## Checked

- Type check, formatting, circular imports and the 19 security script tests: clean. ESLint: no errors, and the two `react-hooks/refs` warnings that were there before.
- The whole Jest run: 620 suites and 14,155 tests passed. The three performance suites run only with `PERF=1` and were not run.
- A browser build of the real app with made-up data: every screen and sheet in light at 390 dp; the main ones also at 360, 412 and 480 dp, with larger text, in dark, with amounts hidden and with nothing entered yet.

Not checked: a phone. Android's own text measuring, shadows, the keyboard, haptics, frame pacing and a screen reader still need [device acceptance](../RELEASE_DEVICE_CHECKS.md).
