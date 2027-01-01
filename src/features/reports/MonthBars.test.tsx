import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text, StyleSheet } from 'react-native';
import { capsuleFill } from '@/components/Capsule';
import { theme } from '@/constants/theme';
import { capsules } from '@/test-support/capsules';
import { MonthBars } from './MonthBars';
import { compactMoney } from '@/lib/compactMoney';
it('draws a month a column: its amount over its own capsule, the last one in coral, and a line at the usual month', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <MonthBars
        months={[
          { month: '2026-09', totalMinor: 10000 },
          { month: '2026-10', totalMinor: 40000 },
        ]}
        usualMinor={20000}
      />
    );
  });
  const column = (label: string) =>
    tree.root.find((n) => typeof n.type === 'string' && n.props.accessibilityLabel === label);
  const amount = (label: string) => column(label).findByType(Text).props.children;
  expect(amount('Sept: ₹100')).toBe('₹100');
  expect(amount('Oct: ₹400')).toBe('₹400');
  expect(capsules(column('Sept: ₹100'))).toEqual([
    { filled: capsuleFill(0.25, 72), height: 72, colour: theme.colors.data },
  ]);
  expect(capsules(column('Oct: ₹400'))).toEqual([{ filled: 72, height: 72, colour: theme.colors.coral }]);
  const line = tree.root.find((n) => typeof n.type === 'string' && n.props.testID === 'usual-month');
  const { bottom, height } = StyleSheet.flatten(line.props.style);
  expect(bottom + height / 2).toBe(capsuleFill(0.5, 72));
  act(() => tree.unmount());
});
it('retains the sign on large net-refund totals', () => {
  expect(compactMoney(-2110000)).toBe('−₹21k');
  expect(compactMoney(2110000)).toBe('₹21k');
});
