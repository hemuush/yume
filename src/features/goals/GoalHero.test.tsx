import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import { theme } from '@/constants/theme';

jest.mock('@/features/shared/ProgressRule', () => ({ ProgressRule: () => null }));

import { ProgressRule } from '@/features/shared/ProgressRule';
import { GoalHero } from './GoalHero';

function render(over: Partial<React.ComponentProps<typeof GoalHero>> = {}) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <GoalHero name="Goa trip" kicker="90% of ₹50,000" saved="₹45,000" fraction={0.9} {...over} />
    );
  });
  const words = tree.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));
  const line = tree.root.findByType(ProgressRule).props;
  act(() => tree.unmount());
  return { words, line };
}

it('reads from the goal and what is saved down to what is left, by when and how much a month that takes', () => {
  const { words, line } = render({
    status: 'Behind',
    toGo: '₹5,000',
    date: '13 Mar 2027',
    perMonth: '₹2,500',
  });
  expect(words).toEqual([
    'Goa trip',
    '₹45,000',
    '90% of ₹50,000 · Behind',
    'To go',
    '₹5,000',
    'By',
    '13 Mar 2027',
    'A month',
    '₹2,500',
  ]);
  expect(line).toMatchObject({ pct: 90, color: undefined });
});

it('names only the facts it has, and turns its line green once the target is met', () => {
  expect(render({ date: '13 Mar 2027' }).words.slice(3)).toEqual(['By', '13 Mar 2027']);
  const met = render({ kicker: 'Reached', fraction: 1, reached: true });
  expect(met.words).toEqual(['Goa trip', '₹45,000', 'Reached']);
  expect(met.line.color).toBe(theme.colors.incomeText);
});
