/** The day sheet's total: red for money out, green for money in, plain when nothing was spent. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';
import { DayTotal } from './DayTotal';
import { theme } from '@/constants/theme';
import type { Transaction } from '@/types';

it.each([
  ['expense', 'expenseText'],
  ['income', 'incomeText'],
  ['transfer', 'textPrimary'],
] as const)('colours a day of one %s', (type, colour) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<DayTotal txs={[{ type, amountMinor: 5000 } as Transaction]} />);
  });
  const value = tree.root.findAllByType(Text).at(-1)!;
  expect(StyleSheet.flatten(value.props.style).color).toBe(theme.colors[colour]);
  act(() => tree.unmount());
});
