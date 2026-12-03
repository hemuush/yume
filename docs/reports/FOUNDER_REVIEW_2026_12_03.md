# Founder review and a real number on day one (3 December 2026)

A business review of Yume using the founder skill pack (a three-lens board and a competitor scan), and the first change it led to. This records a review, not a device test.

## The board

Three reviewers, each applying one published framework (offers, monopoly, product), voted **3 fund if, 0 pass**, averaging **4/10**. The low score is for missing proof, not a bad idea. All three raised the same risks:

1. **Hand entry.** Every rupee is typed by hand, and most payments are small UPI taps. Miss a few days and "free after bills" is wrong, the user stops trusting it, then stops opening the app.
2. **No evidence.** There are no install, retention or interview numbers. Meanwhile there were 35+ polish reports in six weeks, one redesign reverted.
3. **Distribution.** Yume is sideloaded from the project's site, the preview APK is ARM64-only, and nothing submits it to the Play Store.

They also found that onboarding never reached the promise: it asked only for a name and accounts, so Home's number could not be right on day one.

## Competitors (public sources, 3 Dec 2026)

- **Private, typed by hand (where Yume sits):**
  - [Cashew](https://appgoblin.info/apps/com.budget.tracker_app): open source, local, about 4.76★ from about 24K ratings.
  - [Money Manager (Realbyte)](https://apps.apple.com/app/id560481810): about 4.6–4.7★ from about 449K ratings.
  - Also [TapDime](https://play.google.com/store/apps/details?id=com.tapdime.app) and [Monitor](https://play.google.com/store/apps/details?id=com.korah.monitor).
- **Automatic:**
  - [axio](https://appgoblin.info/apps/com.daamitt.walnut.app) reads bank SMS.
  - [Fold](https://echai.ventures/explore/tools/fold-money) links banks through Account Aggregator.
- **Google Play rule:** Play [allows SMS reading only for the default SMS app](https://support.google.com/googleplay/android-developer/answer/10208820?hl=en), with no exception for expense tracking. Automatic capture is mostly closed to a private app.
- **The gap:** the fastest honest hand entry, and one forward-looking "left after bills" number that is right from the start and stays right.
- **The fastest copier:** Cashew.

Ratings come from third-party trackers, not the live store pages.

## The change: Your month

Onboarding now opens on "Know what's free to spend" and ends with a **Your month** step. Take-home pay and rent are two cards, each with a large amount and a tap-to-pick strip of days. A live result card in Home's sky colours shows "Left after rent ₹X a month, about ₹Y a day". [saveStarterMonth](../../src/features/onboarding/starterMonth.ts) records this month's pay if its day has passed, and sets up the next pay and rent as monthly entries that ask before saving. Home therefore shows a real "Left after bills" from the first launch. No slide, section or feature was removed. See [Architecture](../ARCHITECTURE.md) for the behaviour.

## Verification

- **Static checks:** typecheck, lint and formatting pass.
- **Tests:**
  - New [starterMonth tests](../../src/features/onboarding/starterMonth.test.ts) run on real SQLite: pay already in, pay still to come, rent already due, a 31st in February, and no account.
  - The onboarding screen tests cover the step's flow: save with a tapped day, the empty prompt, a failed save, skip, and no account.
  - The full suite result is in the commit message.
- **Rendering:** checked as a browser rendering through React Native for Web, not on a device. The Expo SDK 58 documentation site could not be reached from the build container. The change uses only components the onboarding screen already used.
- **Still open on a phone:** the number pad over the month step, and 200% text.

## Then: usual spends on Home

The competitor scan's other gap is fast hand entry. Yume already knew your usual entries, but only behind a long-press on +. Home now shows them as a row of chips under Expense, Income and Transfer, for example "Chai ₹20". One tap saves that spend for today with Undo. The row stays hidden until something has been logged twice, and nothing was removed from Home. See [Architecture](../ARCHITECTURE.md).

- **Tests:** new [QuickLog tests](../../src/features/home/QuickLog.test.tsx) cover one tap logging for today with Undo, a sensitive entry while amounts are hidden, an empty row, and a refresh after a save elsewhere. The Log again sheet's tests still pass on the shared save.
- **Rendering:** checked in the same browser rendering, light and dark, on the seeded data. A tap on "Chai and samosa ₹640" raised Spent from ₹33,750 to ₹34,390 and showed Undo. This is not a device test.

## Open, from the review

- Logging a UPI spend without opening the app: a notification or widget path, and sharing a UPI receipt to Yume.
- Play Store listing, and an opt-in count of 7, 14 and 30-day logging.
- The root LICENSE carries Expo's copyright notice, not Yume's. The owner chooses the licence.
- Whether Yume is a hobby, a portfolio piece or a business; pricing and offer work depend on it.
