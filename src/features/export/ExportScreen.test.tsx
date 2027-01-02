/**
 * Reports & exports: pick a month, a year or everything, then make a PDF or an Excel file. Only periods with
 * entries are offered, app lock is asked first, and a failure is said out loud.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaInsetsContext: require('react').createContext(null),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const mockFocusCallbacks = new Set<() => (() => void) | void>();
let mockParams: { from?: string; to?: string } = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: { replace: jest.fn(), push: jest.fn() },
  useFocusEffect: (cb: () => (() => void) | void) =>
    require('react').useEffect(() => {
      const cleanup = cb();
      mockFocusCallbacks.add(cb);
      return () => {
        mockFocusCallbacks.delete(cb);
        cleanup?.();
      };
    }, [cb]),
}));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: '#A6B4F2', secondary: '#F0B79A', dot: '#F0B79A', onAccent: '#12130F' }),
}));
const mockPrivacy = { hideAmounts: false };
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => mockPrivacy }));
const mockLock = { lockEnabled: false };
jest.mock('@/lib/AppLockContext', () => ({ useAppLock: () => mockLock }));
const mockAuth = jest.fn(async () => true);
jest.mock('@/lib/appLock', () => ({ authenticate: () => mockAuth() }));
jest.mock('@/components/AppDialog', () => ({ showAlert: jest.fn() }));
jest.mock('@/db/settings', () => ({ getDefaultCurrency: async () => 'INR', getCachedCurrency: () => 'INR' }));
const mockMonths = jest.fn();
const mockRange = jest.fn(async (..._a: unknown[]) => ({ count: 7, spentMinor: 90000 }));
jest.mock('@/db/exportSummary', () => ({
  listEntryMonths: (...a: unknown[]) => mockMonths(...a),
  readRangePreview: (...a: unknown[]) => mockRange(...a),
}));
const mockPdf = jest.fn();
jest.mock('@/lib/exportPdf', () => ({ generateReportPdf: (...a: unknown[]) => mockPdf(...a) }));
const mockXlsx = jest.fn();
jest.mock('@/lib/exportExcel', () => ({ generateExportWorkbookBytes: (...a: unknown[]) => mockXlsx(...a) }));
const mockShare = jest.fn();
jest.mock('@/lib/shareTempFile', () => ({ shareTempFile: (...a: unknown[]) => mockShare(...a) }));

import { theme } from '@/constants/theme';
import ExportScreen from '../../../app/export';

const MONTHS = [
  { month: '2026-09', count: 312, spentMinor: 4826000 },
  { month: '2026-07', count: 40, spentMinor: 100000 },
  { month: '2025-12', count: 9, spentMinor: 5000 },
];

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<ExportScreen />);
  });
  return tree;
}
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const pressLabel = async (tree: ReactTestRenderer, label: string) => {
  const node = tree.root.find(
    (n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function'
  );
  await act(async () => {
    await node.props.onPress();
  });
};
const segmented = (tree: ReactTestRenderer, first: string) =>
  tree.root.find((n) => n.props.options?.[0]?.value === first && typeof n.props.onChange === 'function');
const createButton = (tree: ReactTestRenderer) =>
  tree.root.find((n) => /^Create /.test(n.props.title ?? '') && typeof n.props.onPress === 'function');

beforeEach(() => {
  mockParams = {};
  mockFocusCallbacks.clear();
  mockMonths.mockResolvedValue(MONTHS);
  mockPdf.mockResolvedValue({ bytes: new Uint8Array([1]), pageCount: 3 });
  mockXlsx.mockResolvedValue(new Uint8Array([2]));
  mockShare.mockResolvedValue(undefined);
  mockLock.lockEnabled = false;
  mockAuth.mockResolvedValue(true);
});

describe('Reports & exports', () => {
  const refresh = async () => {
    await act(async () => {
      for (const focus of [...mockFocusCallbacks]) focus()?.();
    });
  };

  it('shows a refresh failure beside the loaded period and retries', async () => {
    const tree = await render();
    mockMonths.mockRejectedValueOnce(new Error('Database busy'));
    await refresh();
    expect(texts(tree)).toContain('Database busy');
    expect(texts(tree)).toContain('September 2026');
    await act(async () => {
      tree.root.find((n) => n.props.title === 'Retry' && n.props.onPress).props.onPress();
    });
    expect(texts(tree)).not.toContain('Database busy');
  });

  it('chooses an available month when the old month disappears', async () => {
    const tree = await render();
    mockMonths.mockResolvedValue([{ month: '2025-12', count: 2, spentMinor: 5000 }]);
    await refresh();
    expect(texts(tree)).toContain('December 2025');
    expect(createButton(tree).props.disabled).toBe(false);
  });

  it('retains a month that still has entries when newer data arrives', async () => {
    const tree = await render();
    mockMonths.mockResolvedValue([{ month: '2026-10', count: 1, spentMinor: 1000 }, ...MONTHS]);
    await refresh();
    expect(texts(tree)).toContain('September 2026');
  });

  it('retains the year kind when the old year disappears', async () => {
    const tree = await render();
    act(() => segmented(tree, 'month').props.onChange('year'));
    mockMonths.mockResolvedValue([{ month: '2025-12', count: 2, spentMinor: 5000 }]);
    await refresh();
    expect(texts(tree)).toContain('2025');
    expect(segmented(tree, 'month').props.value).toBe('year');
  });

  it('opens on the latest month with entries and says what is in it', async () => {
    const tree = await render();
    expect(texts(tree)).toContain('September 2026');
    expect(texts(tree)).toEqual(expect.arrayContaining(['Sep 2026', 'Dec 2025']));
    // Only the picked month is filled.
    const chip = (name: string) =>
      StyleSheet.flatten(
        tree.root.find((n) => n.props.accessibilityLabel === name && typeof n.props.onPress === 'function')
          .props.style
      ).backgroundColor;
    expect(chip('Sep 2026')).toBe(theme.colors.picked);
    expect(chip('Dec 2025')).not.toBe(theme.colors.picked);
    expect(texts(tree).some((t) => t.startsWith('312 entries · spent '))).toBe(true);
    expect(createButton(tree).props.title).toBe('Create PDF');
  });

  it('leaves hidden savings out of the spending it shows', async () => {
    await render();
    expect(mockMonths).toHaveBeenLastCalledWith('INR', false, expect.any(String));
    mockPrivacy.hideAmounts = true;
    try {
      await render();
      expect(mockMonths).toHaveBeenLastCalledWith('INR', true, expect.any(String));
    } finally {
      mockPrivacy.hideAmounts = false;
    }
  });

  it('names the months All time covers', async () => {
    const tree = await render();
    act(() => segmented(tree, 'month').props.onChange('all'));
    expect(texts(tree)).toContain('Dec 2025 – Sep 2026');
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Earlier')).toHaveLength(0);
  });

  it('steps only to months that have entries', async () => {
    const tree = await render();
    await pressLabel(tree, 'Earlier');
    expect(texts(tree)).toContain('July 2026');
    await pressLabel(tree, 'Earlier');
    expect(texts(tree)).toContain('December 2025');
    expect(tree.root.find((n) => n.props.accessibilityLabel === 'Earlier').props.disabled).toBe(true);
  });

  it('makes a PDF for the chosen month in the theme colours and shares it by period', async () => {
    const tree = await render();
    await act(async () => {
      await createButton(tree).props.onPress();
    });
    expect(mockPdf).toHaveBeenCalledWith(
      { kind: 'month', year: 2026, month: 9 },
      { primary: '#A6B4F2', secondary: '#F0B79A', dot: '#F0B79A' },
      { hideSavings: false }
    );
    expect(mockShare).toHaveBeenCalledWith('yume-2026-09-report.pdf', expect.any(Uint8Array), {
      mimeType: 'application/pdf',
      dialogTitle: 'Yume report · September 2026',
    });
  });

  it('makes an Excel file for a whole year', async () => {
    const tree = await render();
    act(() => segmented(tree, 'month').props.onChange('year'));
    await pressLabel(tree, 'Excel file');
    await act(async () => {
      await createButton(tree).props.onPress();
    });
    expect(mockXlsx).toHaveBeenCalledWith({ kind: 'year', year: 2026 });
    expect(mockShare.mock.calls[0][0]).toBe('yume-2026.xlsx');
  });

  it('covers an April to March year, and steps to the one before', async () => {
    const tree = await render();
    act(() => segmented(tree, 'month').props.onChange('fy'));
    expect(texts(tree)).toContain('FY 2026–27');
    expect(texts(tree).some((t) => t.startsWith('352 entries'))).toBe(true);
    await pressLabel(tree, 'Earlier');
    expect(texts(tree)).toContain('FY 2025–26');
    await act(async () => {
      await createButton(tree).props.onPress();
    });
    expect(mockPdf.mock.calls[0][0]).toEqual({ kind: 'fy', year: 2025 });
    expect(mockShare.mock.calls[0][0]).toBe('yume-fy-2025-26-report.pdf');
  });

  it('opens on what Reports was showing: a whole period, or the picked days', async () => {
    mockParams = { from: '2026-07-01', to: '2026-07-31' };
    expect(texts(await render())).toContain('July 2026');
    mockParams = { from: '2026-09-05', to: '2026-09-12' };
    const tree = await render();
    expect(mockRange).toHaveBeenCalledWith('INR', expect.objectContaining(mockParams), false);
    expect(texts(tree).some((t) => t.startsWith('7 entries'))).toBe(true);
    expect(segmented(tree, 'month').props.value).toBeNull();
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Earlier')).toHaveLength(0);
    // Another choice is one tap away, and so is the way back.
    act(() => segmented(tree, 'month').props.onChange('month'));
    expect(texts(tree).some((t) => t.startsWith('Back to '))).toBe(true);
  });

  it('falls back to the latest month when Reports was on one with no entries', async () => {
    mockParams = { from: '2026-10-01', to: '2026-10-31' };
    const tree = await render();
    expect(texts(tree)).toContain('September 2026');
    // Said, so another month is not exported in its place unnoticed; gone once one is picked.
    const note = 'Nothing in October 2026, so this is the latest with entries.';
    expect(texts(tree)).toContain(note);
    await pressLabel(tree, 'Earlier');
    expect(texts(tree)).not.toContain(note);
  });

  it('does not lead back to picked days that hold nothing', async () => {
    mockParams = { from: '2026-10-05', to: '2026-10-12' };
    mockRange.mockResolvedValueOnce({ count: 0, spentMinor: 0 });
    const shown = texts(await render());
    expect(shown).toContain('September 2026');
    expect(shown.some((t) => t.startsWith('Nothing in '))).toBe(true);
    expect(shown.some((t) => t.startsWith('Back to '))).toBe(false);
  });

  it('opens as usual on dates it cannot read', async () => {
    mockParams = { from: '2026-09-31', to: 'soon' };
    expect(texts(await render())).toContain('September 2026');
    mockParams = { from: '2026-09-12', to: '2026-09-05' };
    expect(texts(await render())).toContain('September 2026');
    expect(mockRange).not.toHaveBeenCalled();
  });

  it('says so when nothing was ever logged, without naming another period', async () => {
    mockParams = { from: '2026-10-01', to: '2026-10-31' };
    mockMonths.mockResolvedValue([]);
    const shown = texts(await render());
    expect(shown).toContain('There are no entries to export yet.');
    expect(shown.some((t) => t.startsWith('Nothing in '))).toBe(false);
  });

  it('asks for the phone unlock first with app lock on, and stops if it is refused', async () => {
    mockLock.lockEnabled = true;
    mockAuth.mockResolvedValue(false);
    const tree = await render();
    await act(async () => {
      await createButton(tree).props.onPress();
    });
    expect(mockAuth).toHaveBeenCalled();
    expect(mockPdf).not.toHaveBeenCalled();
    expect(mockShare).not.toHaveBeenCalled();
  });

  it('says so when the export fails', async () => {
    mockPdf.mockRejectedValue(new Error('too many entries'));
    const tree = await render();
    await act(async () => {
      await createButton(tree).props.onPress();
    });
    const { showAlert } = jest.requireMock('@/components/AppDialog');
    expect(showAlert).toHaveBeenCalledWith('Couldn’t create the export', 'too many entries');
  });

  it('has nothing to export on an empty ledger', async () => {
    mockMonths.mockResolvedValue([]);
    const tree = await render();
    expect(texts(tree)).toContain('There are no entries to export yet.');
    expect(createButton(tree).props.disabled).toBe(true);
  });
});
