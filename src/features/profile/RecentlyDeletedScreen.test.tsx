/**
 * The Recently deleted screen: lists deleted items with days left, restores one, hides Restore when an entry
 * can't come back, and shows the empty state. Made-up figures.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';
import { Circle } from 'react-native-svg';
import { theme } from '@/constants/theme';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn(), confirm: jest.fn(), warn: jest.fn() } }));
jest.mock('@/components/ModalSheet', () => ({ ModalSheet: () => null, SheetFooter: () => null }));
jest.mock('@/db/categories', () => ({
  listCategories: async () => [
    { id: 'food', name: 'Food & Dining', icon: 'food', color: '#FF9E7D', isSensitive: false },
  ],
}));
jest.mock('@/db/accounts', () => ({
  listAccounts: async () => [
    { id: 'bank', name: 'HDFC', currency: 'INR' },
    { id: 'usd', name: 'Wise', currency: 'USD' },
  ],
}));
const mockEntries = { current: [] as unknown[] };
const mockRestore = jest.fn(async (_id: string) => {});
jest.mock('@/db/recentlyDeleted', () => ({
  listDeletedEntries: async () => mockEntries.current,
  restoreDeletedEntry: (id: string) => mockRestore(id),
  emptyDeletedEntries: jest.fn(async () => {}),
}));

import RecentlyDeletedScreen from '../../../app/recently-deleted';
import { showAlert } from '@/components/AppDialog';
import { RestoreElsewhereSheet } from '@/features/recentlyDeleted/RestoreElsewhereSheet';

const entry = (over: Record<string, unknown>) => ({
  id: 't1',
  type: 'expense',
  amountMinor: 18_000,
  // This year, so the row leaves the year off.
  date: `${new Date().getFullYear()}-09-26`,
  note: 'Lunch',
  categoryId: 'food',
  accountId: 'bank',
  deletedAt: new Date().toISOString(),
  daysLeft: 30,
  blockedReason: null,
  needs: { account: false, toAccount: false, category: false },
  ...over,
});

function texts(r: ReactTestRenderer): string {
  return (
    r.root
      .findAllByType(Text)
      // The pieces of a caption are glued with non-breaking spaces; read them as people do.
      .map((t) =>
        [t.props.children]
          .flat(Infinity)
          .join('')
          .replace(/\u00A0/g, ' ')
      )
      .join(' | ')
  );
}

async function render() {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(<RecentlyDeletedScreen />);
  });
  return r;
}

describe('Recently deleted screen', () => {
  it('shows an entry in its own account’s currency and names the year of an old one', async () => {
    mockEntries.current = [
      entry({ id: 'u1', accountId: 'usd', amountMinor: 5_000, note: 'Hostel', date: '2025-03-04' }),
    ];
    const r = await render();
    const shown = texts(r);
    expect(shown).toContain('$50');
    expect(shown).not.toContain('₹50');
    // What it was on one line, when and how long on the next.
    expect(shown).toMatch(/Hostel \| 4 Mar 2025 · 30 days left/);
  });

  it('lists deleted entries with the days they have left, and restores one', async () => {
    mockEntries.current = [entry({})];
    const r = await render();
    expect(texts(r)).toContain('Food & Dining');
    expect(texts(r)).toMatch(/Lunch \| 26 Sept? · 30 days left/);
    const restore = r.root.find(
      (n) => n.props.accessibilityLabel === 'Restore Food & Dining, Lunch' && n.props.onPress
    );
    await act(async () => restore.props.onPress());
    expect(mockRestore).toHaveBeenCalledWith('t1');
    act(() => r.unmount());
  });

  it('says how long entries are kept, counts them in chips, and groups them by when they leave', async () => {
    mockEntries.current = [
      entry({ id: 't1', daysLeft: 30 }),
      entry({ id: 't2', daysLeft: 4 }),
      entry({ id: 't3', daysLeft: 12 }),
    ];
    const r = await render();
    const shown = texts(r);
    expect(shown).toContain('Kept for 30 days, then gone for good.');
    expect(shown).toContain('All 3');
    expect(shown).toContain('Leaving soon 1');
    expect(shown).toContain('Leaving this week · 1');
    expect(shown).toContain('Later · 2');
    // The last week is one amber: the heading and the ring round each entry in it.
    const heading = r.root
      .findAllByType(Text)
      .find((t) => [t.props.children].flat().join('') === 'Leaving this week · 1')!;
    expect(StyleSheet.flatten(heading.props.style).color).toBe(theme.colors.warnInk);
    const rings = r.root.findAll((n) => n.type === Circle).map((n) => n.props.stroke);
    expect(rings).toContain(theme.colors.warnInk);
    expect(rings).not.toContain(theme.colors.expense);
    // No summary card above the list.
    expect(shown).not.toContain('Waiting to be restored');
    act(() => r.unmount());
  });

  it('shows only what leaves this week from the Leaving soon chip', async () => {
    mockEntries.current = [entry({ id: 't1', daysLeft: 30 }), entry({ id: 't2', daysLeft: 4 })];
    const r = await render();
    const chip = r.root.find(
      (n) =>
        n.props.accessibilityRole === 'radio' &&
        n.findAllByType(Text).some((t) => /^Leaving soon/.test(String(t.props.children)))
    );
    act(() => chip.props.onPress());
    expect(texts(r)).toContain('Leaving this week · 1');
    expect(texts(r)).not.toContain('Later · 1');
    expect(r.root.findAllByProps({ accessibilityLabel: 'Delete all for good' })).toHaveLength(0);
    act(() => r.unmount());
  });

  it('says why an entry can’t simply come back, and offers to restore it somewhere else', async () => {
    mockEntries.current = [
      entry({
        blockedReason: 'Its account no longer exists',
        needs: { account: true, toAccount: false, category: false },
      }),
    ];
    const r = await render();
    expect(texts(r)).toContain('Its account no longer exists');
    expect(texts(r)).toContain('Restore to…');
    mockRestore.mockClear();
    const restore = r.root.find(
      (n) =>
        n.props.accessibilityLabel ===
          'Restore Food & Dining, Lunch. Its account no longer exists, so pick another' && !!n.props.onPress
    );
    act(() => restore.props.onPress());
    // It opens the sheet to pick in; nothing is restored yet.
    expect(mockRestore).not.toHaveBeenCalled();
    const sheet = r.root.findByType(RestoreElsewhereSheet);
    await act(async () => sheet.props.onRestore({ accountId: 'bank' }));
    expect(mockRestore).toHaveBeenCalledWith('t1');
    expect(r.root.findAllByType(RestoreElsewhereSheet)).toHaveLength(0);
    act(() => r.unmount());
  });

  it('covers a transfer whose account is gone, which may have been savings', async () => {
    const moved = { type: 'transfer', categoryId: null, note: '' };
    mockEntries.current = [
      entry({ ...moved, id: 'gone', accountId: 'bank', toAccountId: 'deleted-savings' }),
      entry({ ...moved, id: 'known', accountId: 'bank', toAccountId: 'usd' }),
    ];
    const r = await render();
    const rows = r.root.findAll((n) => !!n.props.entry && !!n.props.onRestore, { deep: false });
    expect(rows.map((row) => row.props.sensitive)).toEqual([true, false]);
    act(() => r.unmount());
  });

  it('asks before deleting everything for good', async () => {
    mockEntries.current = [entry({})];
    const alert = jest.mocked(showAlert);
    const r = await render();
    const all = r.root.findAll(
      (n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function'
    );
    const emptyButton = all.find((n) => n.props.accessibilityLabel === 'Delete all for good')!;
    act(() => emptyButton.props.onPress());
    expect(alert).toHaveBeenCalledWith(
      'Delete all for good?',
      expect.stringContaining('1 entry'),
      expect.any(Array)
    );
    alert.mockRestore();
    act(() => r.unmount());
  });

  it('shows the empty state when nothing is there', async () => {
    mockEntries.current = [];
    const r = await render();
    expect(texts(r)).toContain('Nothing here');
    act(() => r.unmount());
  });
});

describe('a big tidy-up', () => {
  const restoreButtons = (r: ReactTestRenderer) =>
    r.root.findAll((n) => /^Restore /.test(String(n.props.accessibilityLabel)) && !!n.props.onPress, {
      deep: false,
    });

  it('draws a hundred rows at a time, while the count and Delete all still cover every entry', async () => {
    mockEntries.current = Array.from({ length: 250 }, (_, i) => entry({ id: `bulk${i}`, daysLeft: 30 }));
    const r = await render();
    expect(restoreButtons(r)).toHaveLength(100);
    expect(texts(r)).toContain('All 250');
    const more = () =>
      r.root.find(
        (n) =>
          typeof n.props.onPress === 'function' &&
          n.findAllByType(Text).some((t) => /^Show \d+ more$/.test(String(t.props.children)))
      );
    expect(more().findByType(Text).props.children).toBe('Show 100 more');
    await act(async () => more().props.onPress());
    expect(restoreButtons(r)).toHaveLength(200);
    await act(async () => more().props.onPress());
    expect(restoreButtons(r)).toHaveLength(250);
    expect(texts(r)).not.toMatch(/Show \d+ more/);
    act(() => r.unmount());
  });

  it('offers no Show more when everything fits', async () => {
    mockEntries.current = Array.from({ length: 100 }, (_, i) => entry({ id: `fit${i}` }));
    const r = await render();
    expect(restoreButtons(r)).toHaveLength(100);
    expect(texts(r)).not.toMatch(/Show \d+ more/);
    act(() => r.unmount());
  });
});

describe('a long note', () => {
  it('is cut on its own line, so the date and the days left are still shown whole', async () => {
    mockEntries.current = [entry({ id: 'n1', note: 'x'.repeat(120), date: '2025-03-04' })];
    const r = await render();
    // The shared Text drops a one-line limit at large text sizes; what the screen asks for is on its own props.
    const cut = r.root.findAll(
      (n) => n.props.numberOfLines === 1 && String(n.props.children).startsWith('xxx')
    );
    expect(cut.length).toBeGreaterThan(0);
    expect(texts(r)).toMatch(/4 Mar 2025 · 30 days left/);
    // The time left is not in the line that gets cut.
    cut.forEach((n) => expect(String(n.props.children)).not.toMatch(/days left/));
  });
});
