# Home: bill rows on one line, links on the heading line (3 December 2026)

A small Home polish after the owner chose to keep Home as it is (the usual-spends row tried earlier the same day was taken back out). No section, row or action was removed.

## What changed

- **Upcoming bills with Pay or Review:** the line under the title was "Overdue by 400 days · −" with "₹12,455" wrapping alone onto the next line, and "Overdue" was said again beside the button. It now reads "**₹12,455** · Overdue by 400 days" on one line: the amount first in bold, without a minus (the button already says it is money going out). The status is not repeated beside the button, so a longer title such as "Amazon Pay ICICI bill" fits on one line. The spoken label still has the signed amount and the status. See [UpcomingRow](../../src/features/home/UpcomingRow.tsx).
- **Section headings with a summary line** ("Your accounts", "Upcoming"): the View all / View plan link sits on the title's line instead of halfway between the two lines. Its 48 dp tap target is unchanged. This is the shared [Section](../../src/components/Section.tsx), so it applies to every screen's headings that have a summary line.

## Verification

- Typecheck, lint and formatting pass. The full suite passed before the new row test was added; that test and its file pass on their own.
- A new [Home row test](../../src/features/home/HomeRows.test.tsx) checks the amount-first line, no minus, no repeated status, and the spoken label.
- Checked as a browser rendering through React Native for Web, light and dark, on seeded data, not on a device. The Expo SDK 58 documentation site could not be reached from the build container.
