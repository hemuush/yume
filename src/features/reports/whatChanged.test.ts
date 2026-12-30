import { categoryChanges, filterSpend } from './whatChanged';
import { sameDaysRange } from '@/lib/period';
import type { CategoryBreakdownItem } from '@/db/reports';

const row = (name: string, rupees: number) =>
  ({ categoryId: name, name, color: '#fff', totalMinor: rupees * 100 }) as CategoryBreakdownItem;

describe('categoryChanges', () => {
  it('covers both periods, biggest move first, and adds up to the difference of the totals', () => {
    const changes = categoryChanges(
      [row('Food', 700), row('Rent', 1000), row('Health', 50)],
      [row('Food', 500), row('Rent', 1000), row('Travel', 400)]
    );
    expect(changes.map((c) => [c.name, c.diffMinor])).toEqual([
      ['Travel', -40_000],
      ['Food', 20_000],
      ['Health', 5_000],
      ['Rent', 0],
    ]);
    expect(changes.reduce((sum, c) => sum + c.diffMinor, 0)).toBe(-15_000);
  });

  it('narrows to bills or everyday spending', () => {
    const rows = [row('Rent', 1), row('Food', 1), row('Subscriptions', 1)];
    expect(filterSpend(rows, 'bills').map((r) => r.name)).toEqual(['Rent', 'Subscriptions']);
    expect(filterSpend(rows, 'everyday').map((r) => r.name)).toEqual(['Food']);
    expect(filterSpend(rows, 'all')).toBe(rows);
  });
});

describe('sameDaysRange', () => {
  const november = { start: '2026-11-01', end: '2026-11-30' };
  const december = { start: '2026-12-01', end: '2026-12-31' };

  it('cuts the period before to as many days as have gone by', () => {
    expect(sameDaysRange(december, november, '2026-12-22')).toEqual({
      start: '2026-11-01',
      end: '2026-11-22',
    });
  });

  it('never runs past the end of the period before', () => {
    expect(sameDaysRange(december, november, '2026-12-30')).toEqual(november);
  });

  it('keeps the whole period before once this one is over', () => {
    expect(sameDaysRange(november, december, '2026-12-22')).toBe(december);
  });
});
