/** A paid-off loan's row: its name and "Paid off", opening the loan when tapped. All figures are made up. */
import { Text } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

import { LoanCard } from './LoanCard';
import type { Loan } from '@/types';

it('says Paid off, with nothing to pay, and opens the loan when tapped', () => {
  const loan = { id: 'l1', direction: 'borrowed', counterparty: 'Sample Bank', assetLabel: null } as Loan;
  const onPress = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<LoanCard loan={loan} hue="#FBF0CE" onPress={onPress} />);
  });
  const words = tree.root.findAllByType(Text).map((t) => t.props.children);
  expect(words).toEqual(expect.arrayContaining(['Sample Bank', 'Paid off']));
  expect(words).not.toContain('Pay');
  const row = tree.root.findAll(
    (n) => n.props.accessibilityLabel === 'Sample Bank, paid off' && typeof n.props.onPress === 'function'
  )[0];
  act(() => row.props.onPress());
  expect(onPress).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});
