/** The Goals top card: the total saved, its target and this month's need; and what is withheld with amounts hidden. All figures are made up. */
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

import { formatMoney } from '@/lib/money';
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
          targetMinor: 20000000,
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

  it('shows the total saved against the targets and what the month needs', () => {
    const shown = texts(render());
    expect(shown).toEqual(
      expect.arrayContaining([
        'Saved toward goals',
        formatMoney(5000000),
        '25% saved',
        formatMoney(20000000),
        formatMoney(15000000),
        'December needs',
        formatMoney(100000),
      ])
    );
  });

  it('counts the late goals, and says when the month is covered', () => {
    const shown = texts(render({ toAddMinor: 0, lateCount: 2 }));
    expect(shown).toEqual(expect.arrayContaining(['2 late', 'December', 'Covered']));
  });

  it('says nothing is due when no goal has a date', () => {
    expect(texts(render({ shareMinor: 0, toAddMinor: 0 }))).toContain('Nothing due');
  });

  it('withholds every figure and how many are late with amounts hidden', () => {
    mockHide = true;
    const shown = texts(render({ lateCount: 2 }));
    expect(shown).toContain('Saved toward goals');
    expect(shown.some((t) => t.includes('••••'))).toBe(true);
    expect(shown.join(' ')).not.toMatch(/₹\d|late|is in/);
  });
});
