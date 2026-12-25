import { shareParts } from './CashHero';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

const share = (id: string, minor: number) => ({ id, name: id, minor });

describe('shareParts', () => {
  it('orders by size, leaves out empty and owing accounts, and totals 100', () => {
    const parts = shareParts([
      share('cash', 700),
      share('card', -300),
      share('bank', 6700),
      share('x', 0),
      share('save', 2600),
    ]);
    expect(parts.map((p) => [p.id, p.percent])).toEqual([
      ['bank', 67],
      ['save', 26],
      ['cash', 7],
    ]);
  });

  it('folds everything past the third into Other', () => {
    const parts = shareParts([share('a', 50), share('b', 30), share('c', 10), share('d', 6), share('e', 4)]);
    expect(parts.map((p) => [p.name, p.percent])).toEqual([
      ['a', 50],
      ['b', 30],
      ['c', 10],
      ['Other', 10],
    ]);
  });
});
