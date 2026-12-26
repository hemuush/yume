import { applyScheme, getScheme } from '@/theme/scheme';
import { StyleSheet, Text } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { AllowanceTile } from './AllowanceTile';
import { HOME_INK as SUMMARY_INK } from '@/theme/ink';

const render = (el: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  return r;
};
const words = (r: ReactTestRenderer) =>
  r.root
    .findAllByType(Text)
    .map((t) =>
      [t.props.children]
        .flat(Infinity)
        .filter((c) => typeof c === 'string')
        .join('')
    )
    .join(' | ');
const label = (r: ReactTestRenderer) =>
  r.root.find((n) => typeof n.props.accessibilityLabel === 'string').props.accessibilityLabel as string;

describe.each(['light', 'dark'] as const)('the daily figure under the headline in %s mode', (mode) => {
  const original = getScheme();
  beforeEach(() => {
    applyScheme(mode);
  });
  afterEach(() => {
    applyScheme(original);
  });
  it('says the pace, and nothing about today until something went out', () => {
    const r = render(<AllowanceTile perDayMinor={46700} daysLeft={9} />);
    expect(words(r)).toContain('a day');
    expect(words(r)).not.toContain('Today');
    act(() => r.unmount());
  });

  it('shows what went out today beside the pace, and says so when it is more', () => {
    const under = render(<AllowanceTile perDayMinor={46700} daysLeft={9} todaySpentMinor={12500} />);
    expect(words(under)).toContain('₹342 left today');
    expect(label(under)).toContain('Today ₹125 spent');
    expect(label(under)).not.toContain('over pace');
    const over = render(<AllowanceTile perDayMinor={46700} daysLeft={9} todaySpentMinor={60000} />);
    expect(label(over)).toContain('over pace');
    act(() => under.unmount());
    act(() => over.unmount());
  });

  it('sets today against its own share when it is given, not the pace of the days after it', () => {
    // ₹924 free after ₹243 today, 8 days to come: ₹116 a day after today, but today's own share was (924+243)/9.
    const r = render(
      <AllowanceTile perDayMinor={11600} daysLeft={8} todaySpentMinor={24300} todayBudgetMinor={12967} />
    );
    expect(words(r)).toContain('₹113 over pace');
    expect(label(r)).toContain('₹113 over pace');
    act(() => r.unmount());
  });

  it('says by how much today is over or under the pace, not only with a bar', () => {
    const under = render(<AllowanceTile perDayMinor={46700} daysLeft={9} todaySpentMinor={12500} />);
    expect(words(under)).toContain('₹342 left today');
    const over = render(<AllowanceTile perDayMinor={11600} daysLeft={8} todaySpentMinor={24300} />);
    expect(words(over)).toContain('₹127 over pace');
    act(() => under.unmount());
    act(() => over.unmount());
  });

  it('shows the full available allowance when nothing was spent today', () => {
    const r = render(
      <AllowanceTile perDayMinor={50000} daysLeft={9} todaySpentMinor={0} todayBudgetMinor={45000} />
    );
    expect(words(r)).toContain('₹450 left today');
    expect(label(r)).toContain('₹450 left today');
    act(() => r.unmount());
  });

  it('keeps the warning colour for a day that is meaningfully over, not for a few rupees past its share', () => {
    const colorOf = (r: ReactTestRenderer, text: string) =>
      StyleSheet.flatten(
        r.root.findAllByType(Text).find((t) => [t.props.children].flat(Infinity).join('') === text)!.props
          .style
      ).color;
    // ₹9 over a ₹4,111 day: still said as over pace, but in the normal colour.
    const slight = render(
      <AllowanceTile perDayMinor={411100} daysLeft={27} todaySpentMinor={412000} todayBudgetMinor={411100} />
    );
    expect(words(slight)).toContain('₹9 over pace');
    expect(colorOf(slight, '₹9 over pace')).not.toBe(SUMMARY_INK[mode].negative);
    // ₹127 over a ₹116 day: well past its share, so the warning colour.
    const heavy = render(<AllowanceTile perDayMinor={11600} daysLeft={8} todaySpentMinor={24300} />);
    expect(colorOf(heavy, '₹127 over pace')).toBe(SUMMARY_INK[mode].negative);
    act(() => slight.unmount());
    act(() => heavy.unmount());
  });
});
