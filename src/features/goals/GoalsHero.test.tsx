/** The Goals top card: this month's need, or the total saved; and what is withheld with amounts hidden. All figures are made up. */
import { Text } from 'react-native';
import { create, act, ReactTestRenderer, ReactTestInstance } from 'react-test-renderer';

let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: mockHide, toggleHideAmounts: jest.fn() }),
}));
jest.mock('@/components/CountUpAmount', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  const { formatMoney } = jest.requireActual('@/lib/money');
  return { CountUpAmount: ({ minor }: { minor: number }) => <RNText>{formatMoney(minor)}</RNText> };
});

import { GoalsHero } from './GoalsHero';

const flat = (n: ReactTestInstance | string): string =>
  typeof n === 'string' ? n : n.children.map(flat).join('');
const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map(flat);

function render(over: Partial<React.ComponentProps<typeof GoalsHero>['totals']> = {}) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <GoalsHero
        today="2026-12-23"
        totals={{
          savedMinor: 5000000,
          goalCount: 2,
          shareMinor: 300000,
          toAddMinor: 100000,
          lateCount: 0,
          ...over,
        }}
      />
    );
  });
  return tree;
}

describe('GoalsHero', () => {
  beforeEach(() => {
    mockHide = false;
  });

  it('shows what the month still needs, how much is in and the days left', () => {
    const shown = texts(render());
    expect(shown).toEqual(
      expect.arrayContaining([
        'December still needs',
        '₹1,000',
        'On track',
        '₹2,000 of ₹3,000 is in, 8 days left',
      ])
    );
  });

  it('counts the late goals, and says when the month is covered', () => {
    const shown = texts(render({ toAddMinor: 0, lateCount: 2 }));
    expect(shown).toEqual(
      expect.arrayContaining(['December is covered', '₹3,000', '2 late', 'All of it is in, 8 days left'])
    );
  });

  it('shows the total saved when no goal has a date', () => {
    const shown = texts(render({ shareMinor: 0, toAddMinor: 0, goalCount: 1 }));
    expect(shown).toEqual(expect.arrayContaining(['Saved toward goals', '₹50,000', 'Across 1 goal']));
    expect(shown).not.toContain('On track');
  });

  it('withholds every figure and how many are late with amounts hidden', () => {
    mockHide = true;
    const shown = texts(render({ lateCount: 2 }));
    expect(shown).toContain('Saved toward goals');
    expect(shown.some((t) => t.includes('••••'))).toBe(true);
    expect(shown.join(' ')).not.toMatch(/₹\d|late|is in/);
  });
});
