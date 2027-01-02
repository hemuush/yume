import { dayAtPoint, daysInMonthOf } from './dialDays';

it('counts the days of a month', () => {
  expect(daysInMonthOf('2026-12-14')).toBe(31);
  expect(daysInMonthOf('2026-02-10')).toBe(28);
  expect(daysInMonthOf('2024-02-29')).toBe(29);
});

describe('dayAtPoint', () => {
  // A 200-wide ring in a 31-day month, read on the 27th.
  const at = (day: number, radius = 80) => {
    const angle = -Math.PI / 2 + ((day - 1) / 31) * 2 * Math.PI;
    return dayAtPoint(Math.cos(angle) * radius, Math.sin(angle) * radius, 200, 31, 27);
  };

  it('reads each elapsed day where it sits on the ring, the 1st at the top', () => {
    expect(dayAtPoint(0, -80, 200, 31, 27)).toBe(1);
    for (let day = 1; day <= 27; day++) expect(at(day)).toBe(day);
  });

  it('keeps reading when the finger drifts outside the ring', () => {
    expect(at(9, 140)).toBe(9);
  });

  it('ignores days to come and the middle, where the balance sits', () => {
    expect(at(29)).toBeNull();
    expect(at(9, 40)).toBeNull();
  });
});
