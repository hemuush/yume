/** The period picker: months with what each cost, future and pre-history months off, years, weeks. */
import { Text } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: false, toggleHideAmounts: jest.fn() }),
}));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ dot: '#F0876A', accent: '#8FCBFF', secondary: '#8FE8C8' }),
}));
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));
jest.mock('@/db/reports', () => ({
  getSpendByMonth: jest.fn(async () => ({
    byMonth: new Map([
      ['2025-11', 4_500_000],
      ['2026-09', 7_400_000],
      ['2026-10', 5_340_000],
    ]),
    firstMonth: '2025-11',
  })),
}));

import { compactMoney } from '@/lib/compactMoney';
import { PeriodPicker } from './PeriodPicker';
import { getSpendByMonth } from '@/db/reports';

const today = new Date(2026, 9, 8);
const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));
const button = (r: ReactTestRenderer, label: string) =>
  r.root.find((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function');

async function render(over: Partial<React.ComponentProps<typeof PeriodPicker>> = {}) {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(
      <PeriodPicker
        visible
        onClose={jest.fn()}
        today={today}
        selected={{ kind: 'month', year: 2026, month: 9 }}
        onPickMonth={jest.fn()}
        onCurrent={jest.fn()}
        {...over}
      />
    );
  });
  return r;
}

describe('period picker', () => {
  it('does not reread all-month totals when only the selected period changes', async () => {
    const r = await render();
    const reads = jest.mocked(getSpendByMonth).mock.calls.length;
    const props = r.root.findByType(PeriodPicker).props as React.ComponentProps<typeof PeriodPicker>;
    await act(async () =>
      r.update(<PeriodPicker {...props} selected={{ kind: 'month', year: 2025, month: 11 }} />)
    );
    expect(getSpendByMonth).toHaveBeenCalledTimes(reads);
    expect(button(r, 'December 2025').props.accessibilityState.selected).toBe(true);
    act(() => r.unmount());
  });

  it('explains a totals failure and retries', async () => {
    jest.mocked(getSpendByMonth).mockRejectedValueOnce(new Error('read failed'));
    const r = await render();
    expect(texts(r)).toContain('Couldn’t load spending totals. You can still pick a period.');
    const findRetry = () =>
      r.root.find(
        (n) =>
          n.props.onPress &&
          n.props.accessibilityRole === 'button' &&
          n.findAllByType(Text).some((t) => t.props.children === 'Retry')
      );
    await act(async () => findRetry().props.onPress());
    expect(texts(r)).toContain('₹74k');
    expect(texts(r)).not.toContain('Couldn’t load spending totals. You can still pick a period.');
    act(() => r.unmount());
  });

  it('clears old totals while reopening instead of presenting stale data as current', async () => {
    const r = await render();
    expect(texts(r)).toContain('₹74k');
    const props = r.root.findByType(PeriodPicker).props as React.ComponentProps<typeof PeriodPicker>;
    act(() => r.update(<PeriodPicker {...props} visible={false} />));
    let resolve!: (value: Awaited<ReturnType<typeof getSpendByMonth>>) => void;
    jest.mocked(getSpendByMonth).mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    act(() => r.update(<PeriodPicker {...props} visible />));
    expect(texts(r)).not.toContain('₹74k');
    // Not read yet is not the same as nothing spent.
    expect(texts(r)).not.toContain('—');
    await act(async () => resolve({ byMonth: new Map([['2026-09', 10000]]), firstMonth: '2026-09' }));
    expect(texts(r)).toContain('₹100');
    act(() => r.unmount());
  });

  it('shows what each month cost, and keeps the future and the months before the first entry off', async () => {
    const r = await render();
    expect(texts(r)).toEqual(expect.arrayContaining(['₹74k', '₹53k']));
    expect(button(r, 'September 2026').props.accessibilityValue).toEqual({ text: '₹74k spent' });
    expect(button(r, 'November 2026').props.disabled).toBe(true);
    expect(button(r, 'October 2026, this month').props.disabled).toBe(false);
    act(() => button(r, '2025').props.onPress());
    expect(button(r, 'October 2025').props.disabled).toBe(true);
    expect(button(r, 'November 2025').props.disabled).toBe(false);
  });

  it('follows the chosen year chip into view, and leaves the row alone for the others', async () => {
    const r = await render({ selected: { kind: 'month', year: 2026, month: 9 } });
    expect(button(r, '2026').props.onLayout).toEqual(expect.any(Function));
    expect(button(r, '2025').props.onLayout).toBeUndefined();
    act(() => button(r, '2025').props.onPress());
    expect(button(r, '2025').props.onLayout).toEqual(expect.any(Function));
    expect(button(r, '2026').props.onLayout).toBeUndefined();
  });

  it('picks a month in one tap', async () => {
    const onPickMonth = jest.fn();
    const r = await render({ onPickMonth });
    act(() => button(r, 'September 2026').props.onPress());
    expect(onPickMonth).toHaveBeenCalledWith(2026, 8);
  });

  it('offers years only where the screen has a year view', async () => {
    expect(texts(await render()).includes('Year')).toBe(false);
    const onPickYear = jest.fn();
    const r = await render({ allowYear: true, onPickYear });
    const yearTab = r.root.find(
      (n) =>
        n.props.accessibilityRole === 'radio' &&
        n.findAllByType(Text).some((t) => t.props.children === 'Year')
    );
    act(() => yearTab.props.onPress());
    expect(texts(r)).toEqual(expect.arrayContaining(['₹45k', '₹1.3L']));
    act(() => button(r, '2025').props.onPress());
    expect(onPickYear).toHaveBeenCalledWith(2025);
    expect(texts(r)).toContain('This year');
  });

  it('offers months and weeks to come up to an entry dated ahead', async () => {
    const r = await render({
      lastDay: '2027-01-05',
      weeks: {
        monthLabel: 'October',
        ranges: [{ start: '2026-10-11', end: '2026-10-17' }],
        index: null,
        onPick: jest.fn(),
      },
    });
    expect(button(r, 'December 2026').props.disabled).toBe(false);
    expect(button(r, 'Week 1 of 1, 11–17').props.disabled).toBe(false);
    act(() => button(r, '2027').props.onPress());
    expect(button(r, 'January 2027').props.disabled).toBe(false);
    expect(button(r, 'February 2027').props.disabled).toBe(true);
    act(() => r.unmount());
  });

  it('keeps the year of an entry dated far off, without every year on the way', async () => {
    const r = await render({ lastDay: '2206-10-08' });
    expect(button(r, '2031')).toBeTruthy();
    expect(texts(r)).not.toContain('2032');
    act(() => button(r, '2206').props.onPress());
    expect(button(r, 'October 2206').props.disabled).toBe(false);
    expect(button(r, 'November 2206').props.disabled).toBe(true);
    act(() => r.unmount());
  });

  it('lists the shown month’s weeks, the future ones off', async () => {
    const onPick = jest.fn();
    const r = await render({
      weeks: {
        monthLabel: 'October',
        index: 1,
        ranges: [
          { start: '2026-10-01', end: '2026-10-03' },
          { start: '2026-10-04', end: '2026-10-10' },
          { start: '2026-10-11', end: '2026-10-17' },
        ],
        onPick,
      },
    });
    expect(texts(r)).toEqual(expect.arrayContaining(['Weeks of October', '1–3', '4–10']));
    expect(button(r, 'Week 3 of 3, 11–17').props.disabled).toBe(true);
    act(() => button(r, 'Week 1 of 3, 1–3').props.onPress());
    expect(onPick).toHaveBeenCalledWith('2026-10-01');
  });
});

describe('compactMoney', () => {
  it('shortens amounts to fit under a month', () => {
    expect(compactMoney(85_000)).toBe('₹850');
    expect(compactMoney(450_000)).toBe('₹4.5k');
    expect(compactMoney(6_100_000)).toBe('₹61k');
    expect(compactMoney(12_000_000)).toBe('₹1.2L');
  });
});
