/**
 * The top card of Budgets: what is left (or over) across all limits, how much is used, the month's state and the daily allowance. Made-up figures.
 */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { BudgetsHero } from './BudgetsHero';
import type { BudgetsHeroFigures } from './budgetsOverview';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

const figures = (over: Partial<BudgetsHeroFigures> = {}): BudgetsHeroFigures => ({
  limitMinor: 3_900_000,
  spentMinor: 2_418_000,
  leftMinor: 1_482_000,
  overMinor: 0,
  daysLeft: 13,
  perDayMinor: 69_000,
  expectedPct: 42,
  overCount: 0,
  tone: 'ok',
  ...over,
});

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));

function render(over: Partial<BudgetsHeroFigures> = {}) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<BudgetsHero figures={figures(over)} />);
  });
  return tree;
}

describe('BudgetsHero', () => {
  beforeEach(() => {
    jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
  });
  afterEach(() => jest.restoreAllMocks());

  it('leads with what is left, then spent, budgeted and the daily allowance with the days left', () => {
    const shown = texts(render());
    expect(shown).toEqual(
      expect.arrayContaining([
        'Left this month',
        '₹14,820',
        'Spent',
        '₹24,180',
        'Budgeted',
        '₹39,000',
        '₹690',
        'A day · 13 days left',
      ])
    );
  });

  it('reads the card out in words, with the even pace', () => {
    const tree = render();
    const card = tree.root.find(
      (n) =>
        typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.includes('even month')
    );
    expect(card.props.accessibilityLabel).toContain('₹24,180 spent of ₹39,000');
    expect(card.props.accessibilityLabel).toContain('On track');
    expect(card.props.accessibilityLabel).toContain('₹690 a day, 13 days left.');
  });

  it('names the month on pace, ahead of pace or over budget in one pill', () => {
    expect(texts(render())).toContain('On track');
    expect(texts(render({ tone: 'ahead' }))).toContain('Ahead of pace');
    expect(texts(render({ overCount: 1, tone: 'over' }))).toContain('1 category over');
    expect(texts(render({ overCount: 2, tone: 'over' }))).toContain('2 categories over');
  });

  it('turns to what is over once spending passes the limits', () => {
    const tree = render({
      spentMinor: 4_100_000,
      leftMinor: 0,
      overMinor: 200_000,
      perDayMinor: null,
      tone: 'over',
    });
    const shown = texts(tree);
    expect(shown).toEqual(expect.arrayContaining(['Over this month', '₹2,000']));
    // No allowance is left to spread over the days.
    expect(shown).toContain('—');
  });

  it('says last day, and explains nested limits when there are some', () => {
    const shown = texts(render({ daysLeft: 0, perDayMinor: null, nestedCount: 2 }));
    expect(shown).toContain('A day · Last day');
    expect(shown.some((t) => t.startsWith('Subcategory limits count inside'))).toBe(true);
  });
});
