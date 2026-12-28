/**
 * Combinatorial coverage of the browsable-period cursor (Home, Reports, Transactions): an offset from "now",
 * not an absolute date, so stepping must stay correct across month lengths and year boundaries.
 */
import {
  CURRENT_PERIOD,
  PeriodCursor,
  periodRange,
  previousPeriodRange,
  periodLabel,
  periodShortLabel,
  canStepForward,
  stepPeriod,
} from './period';
import { toLocalIsoDate, parseLocalIsoDate } from './date';

// Reference dates chosen to include month-end days (28-31), leap-Feb, and
// both year boundaries.
const REFERENCES = [
  '2024-01-01',
  '2024-02-29',
  '2024-03-31',
  '2024-06-15',
  '2024-12-31',
  '2025-01-31',
  '2025-07-01',
  '2026-02-28',
  '2026-08-31',
  '2027-11-30',
].map(parseLocalIsoDate);

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const OFFSETS = [0, -1, -2, -3, -6, -11, -12, -13, -18, -24, -36];

describe('periodRange (month) — a full calendar month, start ≤ end, for every reference × offset', () => {
  for (const ref of REFERENCES) {
    for (const offset of OFFSETS) {
      const cursor: PeriodCursor = { granularity: 'month', offset };
      it(`${toLocalIsoDate(ref)} @ offset ${offset}`, () => {
        const range = periodRange(cursor, ref);
        const start = parseLocalIsoDate(range.start);
        const end = parseLocalIsoDate(range.end);
        // Same month & year for start and end.
        expect(start.getFullYear()).toBe(end.getFullYear());
        expect(start.getMonth()).toBe(end.getMonth());
        // Starts on the 1st, ends on that month's real last day.
        expect(start.getDate()).toBe(1);
        expect(end.getDate()).toBe(new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate());
        expect(range.start <= range.end).toBe(true);
        // The anchored month is `offset` months before the reference month.
        const anchor = new Date(ref.getFullYear(), ref.getMonth() + offset, 1);
        expect(start.getFullYear()).toBe(anchor.getFullYear());
        expect(start.getMonth()).toBe(anchor.getMonth());
      });
    }
  }
});

describe('periodRange (year) — a full calendar year for every reference × offset', () => {
  for (const ref of REFERENCES) {
    for (const offset of [0, -1, -2, -5, -10]) {
      const cursor: PeriodCursor = { granularity: 'year', offset };
      it(`${toLocalIsoDate(ref)} @ offset ${offset}`, () => {
        const range = periodRange(cursor, ref);
        const y = ref.getFullYear() + offset;
        expect(range.start).toBe(`${y}-01-01`);
        expect(range.end).toBe(`${y}-12-31`);
      });
    }
  }
});

describe('previousPeriodRange — exactly one period earlier, contiguous with the current one', () => {
  for (const ref of REFERENCES) {
    for (const offset of OFFSETS) {
      for (const granularity of ['month', 'year'] as const) {
        const cursor: PeriodCursor = { granularity, offset };
        it(`${granularity} ${toLocalIsoDate(ref)} @ ${offset}`, () => {
          const cur = periodRange(cursor, ref);
          const prev = previousPeriodRange(cursor, ref);
          expect(prev.end < cur.start).toBe(true);
          // The gap between prev.end and cur.start is exactly one day.
          const dayAfterPrev = new Date(parseLocalIsoDate(prev.end));
          dayAfterPrev.setDate(dayAfterPrev.getDate() + 1);
          expect(toLocalIsoDate(dayAfterPrev)).toBe(cur.start);
          // And it equals periodRange at offset-1.
          expect(prev).toEqual(periodRange({ granularity, offset: offset - 1 }, ref));
        });
      }
    }
  }
});

describe('canStepForward / stepPeriod', () => {
  // The app only ever holds offsets ≤ 0 (0 = current period, negative = past).
  for (const offset of [-30, -12, -5, -3, -1, 0]) {
    for (const granularity of ['month', 'year'] as const) {
      const cursor: PeriodCursor = { granularity, offset };
      it(`canStepForward is (offset < 0): ${granularity} @ ${offset}`, () => {
        expect(canStepForward(cursor)).toBe(offset < 0);
      });
      it(`stepPeriod back always decrements: ${granularity} @ ${offset}`, () => {
        expect(stepPeriod(cursor, -1)).toEqual({ granularity, offset: offset - 1 });
      });
      it(`stepPeriod forward moves toward 0 and never past it: ${granularity} @ ${offset}`, () => {
        const next = stepPeriod(cursor, 1);
        expect(next.offset).toBeLessThanOrEqual(0);
        // At the current period a forward step is a no-op; otherwise it advances by one.
        expect(next.offset).toBe(offset < 0 ? offset + 1 : offset);
      });
    }
  }

  it('stepping back N times then forward N times returns to the current period', () => {
    for (const n of [1, 3, 12, 30]) {
      let c: PeriodCursor = { ...CURRENT_PERIOD };
      for (let i = 0; i < n; i++) c = stepPeriod(c, -1);
      for (let i = 0; i < n; i++) c = stepPeriod(c, 1);
      expect(c).toEqual(CURRENT_PERIOD);
    }
  });
});

describe('periodLabel — names the month or year on screen, with the year only when it is not this one', () => {
  for (const ref of REFERENCES) {
    for (const offset of OFFSETS) {
      for (const granularity of ['month', 'year'] as const) {
        it(`${granularity} ${toLocalIsoDate(ref)} @ ${offset}`, () => {
          const label = periodLabel({ granularity, offset }, ref);
          const start = periodRange({ granularity, offset }, ref).start;
          const year = start.slice(0, 4);
          if (granularity === 'year') expect(label).toBe(year);
          else {
            const month = MONTHS[Number(start.slice(5, 7)) - 1];
            expect(label).toBe(year === String(ref.getFullYear()) ? month : `${month} ${year}`);
          }
        });
      }
    }
  }
});

describe('periodShortLabel', () => {
  const ref = new Date(2026, 9, 5);
  it('shortens the month for the collapsed Home header, adding the year only when it differs', () => {
    expect(periodShortLabel({ granularity: 'month', offset: 0 }, ref)).toBe('Oct');
    expect(periodShortLabel({ granularity: 'month', offset: -12 }, ref)).toBe('Oct 2025');
    expect(periodShortLabel({ granularity: 'year', offset: 0 }, ref)).toBe('2026');
  });
});
