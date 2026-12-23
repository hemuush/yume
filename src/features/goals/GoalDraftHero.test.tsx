/** The goal card the Edit goal and Add money sheets open on: percent, reached, and what is hidden with amounts. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.setTimeout(120000);

jest.mock('./GoalHero', () => ({
  GoalHero: (p: object) =>
    require('react').createElement(require('react-native').View, { testID: 'hero', ...p }),
}));
let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHide }) }));

import { GoalDraftHero } from './GoalDraftHero';
import { formatMoney, formatMaskableMoney } from '@/lib/money';
import { dayMonthYear } from '@/lib/dateLabels';

const mounted: ReactTestRenderer[] = [];
function hero(props: Partial<React.ComponentProps<typeof GoalDraftHero>> = {}) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <GoalDraftHero
        name="Test goal"
        icon="laptop"
        color="#8FCBFF"
        savedMinor={1_000_000}
        targetMinor={4_000_000}
        {...props}
      />
    );
  });
  mounted.push(tree);
  return tree.root.findByProps({ testID: 'hero' }).props;
}

beforeEach(() => {
  mockHide = false;
});
afterEach(() => act(() => mounted.splice(0).forEach((t) => t.unmount())));

describe('GoalDraftHero', () => {
  it('shows the saved amount, the percent of the target, what is left and a bar to match', () => {
    const p = hero({ after: true });
    expect(p.name).toBe('Test goal');
    expect(p.kicker).toBe(`After this · 25% of ${formatMoney(4_000_000)}`);
    expect(p.saved).toBe(formatMaskableMoney(1_000_000, { masked: false }));
    expect(p.fraction).toBeCloseTo(0.25);
    expect(p.toGo).toEqual({ figure: formatMoney(3_000_000) });
    expect(p.date).toBeUndefined();
  });

  it('keeps 100% for a goal that is really reached', () => {
    expect(hero({ savedMinor: 3_990_000 }).kicker).toContain('99%');
  });

  it('adds the target date', () => {
    expect(hero({ after: true, targetDate: '2030-05-01' }).date).toBe(dayMonthYear('2030-05-01'));
  });

  it('leaves what is left and the date to the Edit sheet’s own fields', () => {
    const p = hero({ targetDate: '2030-05-01' });
    expect(p.kicker).toBe(`Savings goal · 25% of ${formatMoney(4_000_000)}`);
    expect(p.toGo).toBeUndefined();
    expect(p.date).toBeUndefined();
  });

  it('says Reached, with a flag, once the target is met', () => {
    const p = hero({ savedMinor: 4_000_000, after: true });
    expect(p.kicker).toBe('After this · Reached');
    expect(p.icon).toBe('flag-checkered');
    expect(p.toGo).toEqual({ reached: true });
  });

  it('says "After this" when the figures are what a payment would make them', () => {
    expect(hero({ after: true }).kicker).toBe(`After this · 25% of ${formatMoney(4_000_000)}`);
  });

  it('hides progress, the amount, what is left and the Reached state when amounts are hidden', () => {
    mockHide = true;
    const p = hero({ savedMinor: 4_000_000, targetDate: '2030-05-01' });
    expect(p.kicker).toBe(`Savings goal · of ${formatMoney(4_000_000)}`);
    expect(p.fraction).toBe(0);
    expect(p.icon).toBe('laptop');
    expect(p.saved).toBe(formatMaskableMoney(4_000_000, { masked: true }));
    expect(p.toGo).toBeUndefined();
    expect(p.date).toBeUndefined();
  });
});
