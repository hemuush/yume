/** The family sheet screen: what it shows, what it saves, and that a locked app asks before sharing the picture. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaInsetsContext: require('react').createContext(null),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-keyboard-controller', () => ({
  KeyboardAwareScrollView: require('react-native').ScrollView,
}));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: '#8FCBFF', secondary: '#8FE8C8', dot: '#FC7B5E' }),
}));
const mockPrivacy = { hideAmounts: false };
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => mockPrivacy }));
const mockLock = { lockEnabled: false };
jest.mock('@/lib/AppLockContext', () => ({ useAppLock: () => mockLock }));
const mockAuth = jest.fn(async () => true);
jest.mock('@/lib/appLock', () => ({ authenticate: () => mockAuth() }));
jest.mock('@/components/AppDialog', () => ({ showAlert: jest.fn() }));
const mockAccounts = jest.fn();
jest.mock('@/db/ledger', () => ({ listAccounts: () => mockAccounts() }));
jest.mock('@/db/loans', () => ({ listLoans: async () => [] }));
jest.mock('@/db/people', () => ({ listPeople: async () => [] }));
const mockSaved = jest.fn();
const mockSave = jest.fn(async (_prefs: unknown) => {});
jest.mock('@/db/settings', () => ({
  getDefaultCurrency: async () => 'INR',
  getFamilySheetPrefs: () => mockSaved(),
  saveFamilySheetPrefs: (prefs: unknown) => mockSave(prefs),
}));
jest.mock('@/db/currencyCache', () => ({
  ...jest.requireActual('@/db/currencyCache'),
  getCachedCurrency: () => 'INR',
}));
// The SVG draws nothing here: its words are kept as Text, and saving it answers with one byte.
const mockPng = jest.fn();
jest.mock('react-native-svg', () => {
  const { Component } = require('react');
  const { Text: Words, View } = require('react-native');
  class Svg extends Component<{ children?: unknown }> {
    toDataURL(done: (base64: string) => void, size: unknown) {
      mockPng(size);
      done('AQ==');
    }
    render() {
      return <View>{this.props.children as never}</View>;
    }
  }
  return {
    __esModule: true,
    default: Svg,
    Rect: () => null,
    ...Object.fromEntries(
      ['Circle', 'Defs', 'Ellipse', 'Line', 'RadialGradient', 'Stop'].map((name) => [name, () => null])
    ),
    Text: ({ children }: { children?: unknown }) => <Words>{children as never}</Words>,
  };
});
jest.mock('@/components/SegmentedControl', () => ({ SegmentedControl: () => null }));
const mockShare = jest.fn(async (..._args: unknown[]) => {});
jest.mock('@/lib/shareTempFile', () => ({ shareTempFile: (...args: unknown[]) => mockShare(...args) }));

import { DEFAULT_FAMILY_SHEET } from '@/lib/familySheet';
import FamilySheetScreen from '../../../app/family-sheet';

const ACCOUNTS = [
  {
    id: 'a1',
    name: 'Salary account',
    type: 'bank',
    currency: 'INR',
    currentBalanceMinor: 8420000,
    archived: false,
  },
  {
    id: 'a2',
    name: 'Rainy day',
    type: 'savings',
    currency: 'INR',
    currentBalanceMinor: 1580000,
    archived: false,
  },
];

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<FamilySheetScreen />);
  });
  return tree;
}
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const shareButton = (tree: ReactTestRenderer) =>
  tree.root.find((n) => n.props.title?.startsWith('Share picture') && typeof n.props.onPress === 'function');
const press = async (tree: ReactTestRenderer) => {
  await act(async () => {
    await shareButton(tree).props.onPress();
  });
};

beforeEach(() => {
  mockAccounts.mockResolvedValue(ACCOUNTS);
  mockSaved.mockResolvedValue(DEFAULT_FAMILY_SHEET);
  mockAuth.mockResolvedValue(true);
  mockLock.lockEnabled = false;
  mockPrivacy.hideAmounts = false;
});

it('draws what you have, and masks savings in the picture while amounts are hidden', async () => {
  mockPrivacy.hideAmounts = true;
  const tree = await render();
  const shown = texts(tree).join('|');
  expect(shown).toContain('Salary account');
  expect(shown).toContain('₹84,200');
  expect(shown).toContain('₹••••');
  expect(shown).not.toContain('₹15,800');
  expect(shown).toContain('Hide amounts is on, so savings show as ••••.');
  // The total would give the hidden amount away.
  expect(shown).not.toContain('₹1,00,000');
  act(() => tree.unmount());
});

it('says when there is nothing to put in, and shares nothing', async () => {
  mockAccounts.mockResolvedValue([]);
  const tree = await render();
  expect(texts(tree)).toContain('Nothing to put in yet');
  expect(shareButton(tree).props.disabled).toBe(true);
  act(() => tree.unmount());
});

it('saves a switch as it is turned', async () => {
  const tree = await render();
  const amounts = tree.root.find((n) => n.props.title === 'Amounts' && n.props.onChange);
  await act(async () => {
    amounts.props.onChange(false);
  });
  expect(mockSave).toHaveBeenCalledWith({ ...DEFAULT_FAMILY_SHEET, amounts: false });
  expect(texts(tree).join('|')).not.toContain('₹84,200');
  act(() => tree.unmount());
});

it('asks for the phone’s unlock first when app lock is on', async () => {
  mockLock.lockEnabled = true;
  mockAuth.mockResolvedValue(false);
  const tree = await render();
  await press(tree);
  expect(mockPng).not.toHaveBeenCalled();
  mockAuth.mockResolvedValue(true);
  await press(tree);
  expect(mockPng).toHaveBeenCalledWith(expect.objectContaining({ width: 1080 }));
  expect(mockShare).toHaveBeenCalledWith(
    expect.stringMatching(/^yume-family-sheet-\d{4}-\d{2}-\d{2}\.png$/),
    new Uint8Array([1]),
    expect.objectContaining({ mimeType: 'image/png' })
  );
  act(() => tree.unmount());
});

it('keeps a note that was still being typed when the screen is left', async () => {
  const tree = await render();
  const input = tree.root.find(
    (n) => n.props.accessibilityLabel === 'Papers and anything else' && n.props.onChangeText
  );
  act(() => input.props.onChangeText('Blue file'));
  expect(mockSave).not.toHaveBeenCalled();
  await act(async () => {
    tree.unmount();
  });
  expect(mockSave).toHaveBeenCalledWith({ ...DEFAULT_FAMILY_SHEET, note: 'Blue file' });
});

it('keeps what is typed while an earlier save is still being written', async () => {
  let written!: () => void;
  mockSave.mockImplementationOnce(() => new Promise<void>((resolve) => (written = resolve)));
  const tree = await render();
  const input = tree.root.find(
    (n) => n.props.accessibilityLabel === 'Papers and anything else' && n.props.onChangeText
  );
  act(() => input.props.onChangeText('Blue file'));
  act(() => input.props.onBlur());
  act(() => input.props.onChangeText('Blue file, top shelf'));
  await act(async () => written());
  await act(async () => {
    tree.unmount();
  });
  expect(mockSave).toHaveBeenLastCalledWith({ ...DEFAULT_FAMILY_SHEET, note: 'Blue file, top shelf' });
});
