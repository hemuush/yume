/** The account picker names an investment as an investment (not "savings") and gives it its kind’s icon. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import type { Account } from '@/types';

jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: '#8FCBFF', secondary: '#C9B8FF' }),
}));
let mockHideAmounts = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHideAmounts }) }));
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('@/components/Amount', () => ({ Amount: () => null }));
jest.mock('@/hooks/useStacked', () => ({ useStacked: () => true }));
jest.mock('@/components/MaterialCommunityIcons', () => 'MaterialCommunityIcons');
jest.mock('@expo/vector-icons/Feather', () => 'Feather');

import { AccountPickList } from './AccountPickList';

const account = (over: Partial<Account>): Account =>
  ({
    id: 'a',
    name: 'Groww',
    type: 'savings',
    currency: 'INR',
    currentBalanceMinor: 4563900,
    ...over,
  }) as Account;

function render(accounts: Account[]) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<AccountPickList accounts={accounts} activeId={null} onPick={jest.fn()} />);
  });
  return tree;
}
const subs = (tree: ReactTestRenderer) =>
  tree.root
    .findAllByType(Text)
    .map((t) => [t.props.children].flat(Infinity).join(''))
    .filter((t) => /^(investment|savings)\b/.test(t));
const icons = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => (n.type as unknown) === 'MaterialCommunityIcons').map((n) => n.props.name);

describe('AccountPickList', () => {
  it('names an investment as an investment, with its kind and that kind’s icon', () => {
    const tree = render([account({ investment: { kind: 'mutual_fund' } as Account['investment'] })]);
    expect(subs(tree)[0]).toMatch(/^investment · mutual fund$/);
    expect(icons(tree)).toEqual(['chart-areaspline']);
  });

  it('keeps a plain savings account as savings with the piggy bank', () => {
    const tree = render([account({ name: 'HDFC Savings' })]);
    expect(subs(tree)[0]).toBe('savings');
    expect(icons(tree)).toEqual(['piggy-bank']);
  });

  it('speaks the account type and lets a long name wrap on a stacked layout', () => {
    const name = 'Emergency savings and home repairs';
    const tree = render([account({ name })]);
    expect(tree.root.findAllByProps({ accessibilityLabel: `${name}, savings` }).length).toBeGreaterThan(0);
    expect(
      tree.root.findAllByType(Text).find((text) => text.props.children === name)!.props.numberOfLines
    ).toBeUndefined();
    act(() => tree.unmount());
  });

  it('speaks the balance it shows, masked when it is', () => {
    const balance = () => {
      const tree = render([account({ name: 'HDFC Savings' })]);
      const row = tree.root.findAll((n) => n.props.accessibilityRole === 'button')[0];
      const { text } = row.props.accessibilityValue;
      act(() => tree.unmount());
      return text;
    };
    expect(balance()).toBe('₹45,639');
    mockHideAmounts = true;
    expect(balance()).toBe('₹••••');
    mockHideAmounts = false;
  });
});
