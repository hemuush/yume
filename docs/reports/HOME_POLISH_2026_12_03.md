# Home polish: one month card, calm headings — 3 December 2026

A refinement of the existing Home, not a redesign. Every section, figure, action and route stays where it was (the
reverted redesign in #89 removed sections; this keeps them all). It was checked against screenshots of the real
Home components rendered in a browser with sample data, before and after.

## What changed

- **Month card is one surface.** The sky was a rounded box inside the white card, with "Left after bills" outside
  it. The sky now runs edge to edge across the top of the card, behind the label row, the figure and today's line,
  and stops where the legend starts; the legend and "How it adds up" sit on the card's white. The label on the sky
  is 13 dp medium in the sky's secondary ink, so it reads as the figure's name. The sky's height follows the
  figure's layout (`ThisMonthHero`, `hero.styles.ts`).
- **Period chip on the sky.** `MonthPill` gains `onSky`: a 32 dp chip (44 dp touch area through hit slop) in the
  sky's chip colour and ink, without the calendar icon, matching the card's "7 days" chip. `renderPeriod` now
  receives whether the chip is on the sky; in the week view, which draws on the white card, the chip keeps its
  usual style.
- **Section headings.** `SECTION_TITLE` (every screen's `Section`) is a 16 dp bold sentence-case title in the text
  colour instead of a 12 dp grey uppercase label. Titles were already written in sentence case.
- **One minus sign.** `Amount` and Home's Upcoming rows showed a hyphen ("-₹18,000") beside Recent activity's true
  minus ("−₹640"). Displayed negatives now use the true minus. `formatMoney` is unchanged, so CSV and spreadsheet
  exports keep the hyphen that spreadsheets read as a number.
- **Recent activity days.** Day names are 12 dp sentence case ("Today", "Yesterday", "Dec 1") instead of small
  capitals, and the line between days has the same inset as the line between entries.

No query, calculation, stored value, privacy rule or navigation target changed.

## Verification

Typecheck, lint and formatting pass. The full suite ran on 3 Dec 2026: 501 suites passed, 3 skipped; three Home
tests still expected the hyphen and were updated to the true minus, then passed. Light
and dark modes, the opened calculation and the week view were rendered from the components themselves. This is a
browser rendering through React Native for Web, not a device run: a phone check should cover 200% text, a negative
balance on the sky, the header's collapse over the new card, and month swipes.
