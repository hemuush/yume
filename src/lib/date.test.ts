import {
  toLocalIsoDate,
  addMonthsToIsoDate,
  monthsBetweenIsoDates,
  daysUntilIsoDate,
  isoDatesInRange,
  wholeDaysBetween,
  isIsoDate,
} from './date';
import { setTimeZone } from '@/test-support/timeZone';

describe('isIsoDate', () => {
  it.each(['2026-02-29', '2026-02-31', '2026-13-01', '2026-00-01', '2026-01-00', '2026-1-01', undefined])(
    'rejects invalid calendar dates from route parameters (%s)',
    (value) => expect(isIsoDate(value)).toBe(false)
  );
  it.each(['2024-02-29', '2026-01-31', '2026-12-31'])('accepts a real calendar date (%s)', (value) =>
    expect(isIsoDate(value)).toBe(true)
  );
});

describe('toLocalIsoDate', () => {
  it('formats using the Date object’s own local fields, not a UTC conversion', () => {
    expect(toLocalIsoDate(new Date(2024, 0, 31))).toBe('2024-01-31'); // Jan 31, local midnight
    expect(toLocalIsoDate(new Date(2024, 11, 1))).toBe('2024-12-01');
  });

  it('pads single-digit months and days', () => {
    expect(toLocalIsoDate(new Date(2024, 2, 5))).toBe('2024-03-05');
  });
});

describe('isoDatesInRange', () => {
  it('lists every date from `from` to `to`, inclusive', () => {
    expect(isoDatesInRange('2026-09-08', '2026-09-11')).toEqual([
      '2026-09-08',
      '2026-09-09',
      '2026-09-10',
      '2026-09-11',
    ]);
  });

  it('is a single date when `from` equals `to`', () => {
    expect(isoDatesInRange('2026-09-10', '2026-09-10')).toEqual(['2026-09-10']);
  });

  it('rolls over a month boundary correctly', () => {
    expect(isoDatesInRange('2026-09-29', '2026-10-02')).toEqual([
      '2026-09-29',
      '2026-09-30',
      '2026-10-01',
      '2026-10-02',
    ]);
  });
});

describe('addMonthsToIsoDate', () => {
  it('adds whole months, rolling over year boundaries', () => {
    expect(addMonthsToIsoDate('2024-11-15', 2)).toBe('2025-01-15');
  });

  it('clamps a nonexistent day (Jan 31 + 1 month) to the last day of the target month, never overflowing into the next', () => {
    expect(addMonthsToIsoDate('2024-01-31', 1)).toBe('2024-02-29'); // 2024 is a leap year: Feb has 29 days
    expect(addMonthsToIsoDate('2023-01-31', 1)).toBe('2023-02-28');
    expect(addMonthsToIsoDate('2026-03-31', 1)).toBe('2026-04-30');
    expect(addMonthsToIsoDate('2026-05-31', -1)).toBe('2026-04-30'); // clamps going backwards too
    expect(addMonthsToIsoDate('2024-02-29', 12)).toBe('2025-02-28'); // leap day, a year on
  });

  it('with an anchorDay, climbs back to the real day once the month has room for it', () => {
    // Stepping forward from an already-clamped Feb 28 without the anchor would stick on the 28th.
    expect(addMonthsToIsoDate('2026-02-28', 1)).toBe('2026-03-28');
    expect(addMonthsToIsoDate('2026-02-28', 1, 31)).toBe('2026-03-31');
    expect(addMonthsToIsoDate('2026-03-31', 1, 31)).toBe('2026-04-30');
    expect(addMonthsToIsoDate('2025-02-28', 12, 29)).toBe('2026-02-28');
    expect(addMonthsToIsoDate('2027-02-28', 12, 29)).toBe('2028-02-29');
  });

  it('is a no-op for 0 months', () => {
    expect(addMonthsToIsoDate('2024-06-10', 0)).toBe('2024-06-10');
  });

  it.each(['Pacific/Kiritimati', 'Asia/Kolkata', 'UTC', 'America/New_York', 'Pacific/Pago_Pago'])(
    'never round-trips through UTC, so it is correct in %s',
    (zone) => {
      const back = setTimeZone(zone);
      try {
        // A date-only string parsed via `new Date(str)` is UTC midnight, the day before west of Greenwich; written
        // with `toISOString()`, a local midnight is the day before east of it.
        expect(addMonthsToIsoDate('2024-01-01', 0)).toBe('2024-01-01');
        expect(addMonthsToIsoDate('2024-01-31', 1)).toBe('2024-02-29');
      } finally {
        back();
      }
    }
  );
});

describe('monthsBetweenIsoDates', () => {
  it('counts whole elapsed months, flooring a partial final month', () => {
    expect(monthsBetweenIsoDates('2025-09-05', '2026-09-04')).toBe(11); // one day short of 12 full months
    expect(monthsBetweenIsoDates('2025-09-05', '2026-09-05')).toBe(12);
  });

  it('never goes negative for a start date after the reference date', () => {
    expect(monthsBetweenIsoDates('2026-09-05', '2025-01-01')).toBe(0);
  });
});

describe('daysUntilIsoDate', () => {
  const iso = (d: Date) => toLocalIsoDate(d);
  const shift = (days: number) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + days);
    return iso(d);
  };

  it('is 0 for today, negative for the past, positive for the future', () => {
    expect(daysUntilIsoDate(shift(0))).toBe(0);
    expect(daysUntilIsoDate(shift(-3))).toBe(-3);
    expect(daysUntilIsoDate(shift(10))).toBe(10);
  });

  it('measures from local midnight, so the current time of day never changes the count', () => {
    for (const [hour, minute] of [
      [0, 0],
      [12, 0],
      [23, 59],
    ])
      expect(daysUntilIsoDate('2026-03-05', new Date(2026, 2, 4, hour, minute))).toBe(1);
  });
});

describe('wholeDaysBetween', () => {
  it('counts calendar days in either direction, over month and clock changes', () => {
    expect(wholeDaysBetween('2026-09-28', '2026-10-02')).toBe(4);
    expect(wholeDaysBetween('2026-10-02', '2026-09-28')).toBe(-4);
    expect(wholeDaysBetween('2026-03-01', '2026-04-01')).toBe(31);
    expect(wholeDaysBetween('2026-10-01', '2026-11-30')).toBe(60);
    expect(wholeDaysBetween('', '2026-10-02')).toBeNaN();
    const back = setTimeZone('America/New_York');
    try {
      // The clocks go forward on 8 March 2026 (a 23-hour day) and back on 1 November (25 hours).
      expect(wholeDaysBetween('2026-03-08', '2026-03-09')).toBe(1);
      expect(wholeDaysBetween('2026-11-01', '2026-11-02')).toBe(1);
      expect(wholeDaysBetween('2026-11-02', '2026-11-01')).toBe(-1);
    } finally {
      back();
    }
  });
});
