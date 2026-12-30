/**
 * Two ways a row that is meant to reflow silently does not, both from how Yoga (React Native's layout engine) works.
 * Found by laying out every screen with the real engine at 130% and 200% text.
 */
import fs from 'fs';
import path from 'path';

const src = path.join(__dirname, '..');
const read = (file: string) => fs.readFileSync(path.join(src, file), 'utf8');
const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
  });

/** Rows laid out by other means (a stacked variant, or a control that never needs a second line). */
const CHECKED = [
  'features/transactions/ActivityDayBar.tsx:summary',
  'features/profile/SettingsSafety.tsx:copy',
  'features/plan/UpcomingDates.tsx:headText',
];

it('gives a growing and shrinking child a minWidth, not only a flexBasis, so its row can wrap', () => {
  // The one flexible child of a row gets a basis of 0 whatever flexBasis says, so the row never ran out of room and the
  // name beside a wide amount was squeezed to a letter or two a line.
  const offenders = files(src).flatMap((file) =>
    [...fs.readFileSync(file, 'utf8').matchAll(/(\w+): \{([^{}]*)\}/g)]
      .filter(
        ([, , body]) =>
          /flexGrow: [1-9]/.test(body) &&
          /flexShrink: [1-9]/.test(body) &&
          /flexBasis: [1-9]/.test(body) &&
          !/minWidth: [1-9]/.test(body)
      )
      .map(([, name]) => `${path.relative(src, file).split(path.sep).join('/')}:${name}`)
  );
  expect(offenders.filter((o) => !CHECKED.includes(o))).toEqual([]);
});

it.each([
  ['features/plan/PlanMoneyRow.tsx', 's.copy', 's.copyStacked', 'copyStacked'],
  [
    'features/loans/LoanSchedule.tsx',
    'styles.description',
    'styles.descriptionStacked',
    'descriptionStacked',
  ],
])('%s drops flex: 1 once its row is a column inside a folding panel', (file, base, stacked, name) => {
  // Under a panel of fixed height, `flex: 1` in a column is a height of 0: the lines were drawn on top of each other.
  const text = read(file);
  expect(text).toContain(`[${base}, stacked && ${stacked}]`);
  expect(text).toMatch(new RegExp(`${name}: \\{ flex: 0`));
});
