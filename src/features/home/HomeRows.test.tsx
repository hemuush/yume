/** Home's Upcoming row: the title, when, the amount, and what a bill that is due or late says. */
import { Text } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ dot: '#F0876A', accent: '#8FCBFF', secondary: '#8FE8C8' }),
}));
jest.mock('@expo/vector-icons/Feather', () => 'Feather');
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.useFakeTimers();
beforeEach(() => jest.setSystemTime(new Date(2026, 9, 17, 12)));
import { UpcomingRow } from './UpcomingRow';

const text = (r: ReactTestRenderer) =>
  r.root
    .findAllByType(Text)
    .map((t) =>
      [t.props.children]
        .flat(Infinity)
        .filter((c) => typeof c === 'string' || typeof c === 'number')
        .join('')
    )
    .join(' | ');
const render = (el: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  return r;
};
const label = (r: ReactTestRenderer) =>
  r.root.find((n) => typeof n.props.accessibilityLabel === 'string' && n.props.onPress).props
    .accessibilityLabel as string;

describe('Home upcoming row', () => {
  const row = (over: Partial<React.ComponentProps<typeof UpcomingRow>> = {}) => (
    <UpcomingRow
      title="Loan EMI"
      subtitle="Tomorrow"
      amountMinor={500_000}
      sign="-"
      date="2026-10-18"
      onPress={jest.fn()}
      {...over}
    />
  );

  it('shows the title, when, and the amount', () => {
    const t = text(render(row()));
    expect(t).toContain('Loan EMI');
    expect(t).toContain('Tomorrow');
    expect(t).toContain('−₹5,000');
  });

  it('shows what else the same rule owes this month, with or without its own when', () => {
    const extra = '+2 more this month, ₹200';
    expect(text(render(row({ extra })))).toContain(extra);
    expect(text(render(row({ subtitle: '', extra })))).toContain(extra);
  });

  it('puts a status chip and a Pay button on a bill that is due now', () => {
    const r = render(row({ date: '2026-10-17', subtitle: 'Today', urgent: true, actionLabel: 'Pay' }));
    expect(text(r)).toContain('Due now');
    expect(text(r)).toContain('Pay');
    expect(label(r)).toContain('Pay');
  });

  it('labels an earlier unpaid bill Overdue instead of Due now', () => {
    const r = render(row({ date: '2026-10-16', subtitle: 'Yesterday', urgent: true, actionLabel: 'Pay' }));
    expect(text(r)).toContain('Overdue');
    expect(text(r)).not.toContain('Due now');
  });

  it('on Home, a bill with Pay shows its amount without a minus and says how late once', () => {
    const r = render(
      row({ date: '2026-10-16', subtitle: 'Yesterday', urgent: true, actionLabel: 'Pay', payInline: true })
    );
    const t = text(r);
    expect(t.split(' | ')).toEqual(expect.arrayContaining(['Yesterday', '₹5,000', 'Pay']));
    expect(t).not.toContain('−');
    expect(t).not.toContain('Overdue');
    expect(label(r)).toBe('Loan EMI, Yesterday, −₹5,000, Overdue, Pay');
  });
});
