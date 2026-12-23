/** The pieces of the Investments page: the chart, the form that updates every value, and the account sheet's panel. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHide }) }));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: '#8FCBFF', secondary: '#8FE8C8', onAccent: '#12130F' }),
}));
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer, visible }: { children: unknown; footer?: unknown; visible: boolean }) =>
    visible ? require('react').createElement(require('react').Fragment, null, children, footer) : null,
  SheetLink: () => null,
  SheetFooter: () => null,
}));
jest.mock('@/components/SheetFlow', () => ({
  SheetFlow: ({ children }: { children: unknown }) =>
    require('react').createElement(require('react').Fragment, null, children),
}));
const mockAdd = jest.fn();
jest.mock('@/db/valuations', () => ({ addValuations: (...a: unknown[]) => mockAdd(...a) }));

import { WorthChart } from './WorthChart';
import { UpdateValuesSheet } from './UpdateValuesSheet';
import { InvestmentPanel } from './InvestmentPanel';
import { buildPortfolio } from '@/lib/portfolio';
import type { Account } from '@/types';
import { formatMoney } from '@/lib/money';

// Amounts are written in the device's own grouping, so expectations are built the same way.
const inr = (minor: number) => formatMoney(minor, 'INR');

const TODAY = '2026-10-24';
const inv = (
  id: string,
  name: string,
  value: number,
  valuedAt: string | null,
  gain: number | null
): Account =>
  ({
    id,
    name,
    type: 'savings',
    currency: 'INR',
    archived: false,
    openingBalanceMinor: value,
    currentBalanceMinor: value,
    createdAt: '2025-01-01 10:00:00',
    investment: {
      investedMinor: value,
      takenOutMinor: 0,
      gainMinor: gain,
      valuedAt,
      lastValueMinor: null,
      kind: null,
      fundingAccountId: null,
    },
  }) as Account;
const fund = inv('fund', 'Nifty 50', 438_000_00, '2026-10-12', 38_000_00);
const gold = inv('gold', 'Gold', 100_000_00, '2026-08-01', 0);
const never = inv('new', 'Fresh fund', 5_000_00, null, null);

const render = (el: React.ReactElement) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(el);
  });
  return tree;
};
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

beforeEach(() => {
  mockHide = false;
  mockAdd.mockReset().mockResolvedValue(undefined);
});

describe('WorthChart', () => {
  const points = [
    { date: '2026-04-01', valueMinor: 100_000_00, putInMinor: 90_000_00 },
    { date: '2026-10-01', valueMinor: 120_000_00, putInMinor: 100_000_00 },
  ];
  const chart = (shown: typeof points, masked = false) =>
    render(<WorthChart title="Over time" points={shown} currency="INR" masked={masked} color="#000000" />);
  it('draws nothing until there are two days to join', () => {
    expect(chart(points.slice(0, 1)).toJSON()).toBeNull();
  });
  it('describes itself in words, and hides the figures when masked', () => {
    const label = (tree: ReactTestRenderer) =>
      tree.root.find((n) => n.props.accessibilityRole === 'image').props.accessibilityLabel;
    expect(label(chart(points))).toContain(inr(120_000_00));
    expect(label(chart(points, true))).not.toContain(inr(120_000_00));
  });
});

describe('UpdateValuesSheet', () => {
  const holdings = () => buildPortfolio([fund, gold, never], 'INR', TODAY, { estimates: true }).holdings;
  const sheet = (extra: object = {}) =>
    render(
      <UpdateValuesSheet
        visible
        holdings={holdings()}
        tones={new Map()}
        today={TODAY}
        onClose={jest.fn()}
        onChanged={jest.fn()}
        {...extra}
      />
    );
  const fields = (tree: ReactTestRenderer) =>
    tree.root.findAll(
      (n) =>
        /worth today$/.test(n.props.accessibilityLabel ?? '') && !!n.props.onChangeText && !!n.props.style
    );
  const field = (tree: ReactTestRenderer, name: string) =>
    fields(tree).find((n) => n.props.accessibilityLabel === `${name}, worth today`)!;
  const button = (tree: ReactTestRenderer) =>
    tree.root.find((n) => typeof n.props.title === 'string' && typeof n.props.onPress === 'function');
  const type = (tree: ReactTestRenderer, name: string, text: string) =>
    act(() => field(tree, name).props.onChangeText(text));

  it('lists the ones that need a value first', () => {
    const labels = fields(sheet()).map((n) => n.props.accessibilityLabel.split(',')[0]);
    expect([...new Set(labels)]).toEqual(['Gold', 'Fresh fund', 'Nifty 50']);
  });

  it('saves only the values that were typed, all at once, for today', async () => {
    const onChanged = jest.fn();
    const onClose = jest.fn();
    const tree = sheet({ onChanged, onClose });
    expect(button(tree).props.title).toBe('Done');
    type(tree, 'Gold', '101500');
    type(tree, 'Fresh fund', '5200.50');
    expect(button(tree).props.title).toBe('Save 2 values');
    await act(async () => button(tree).props.onPress());
    expect(mockAdd).toHaveBeenCalledTimes(1);
    expect(mockAdd).toHaveBeenCalledWith(TODAY, [
      { accountId: 'gold', valueMinor: 101_500_00 },
      { accountId: 'new', valueMinor: 5_200_50 },
    ]);
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes without saving when nothing was typed', async () => {
    const onClose = jest.fn();
    const tree = sheet({ onClose });
    await act(async () => button(tree).props.onPress());
    expect(mockAdd).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps what was typed and says why when it cannot save', async () => {
    mockAdd.mockRejectedValueOnce(new Error('Disk full'));
    const onClose = jest.fn();
    const tree = sheet({ onClose });
    type(tree, 'Gold', '101500');
    await act(async () => button(tree).props.onPress());
    expect(texts(tree)).toContain('Disk full');
    expect(field(tree, 'Gold').props.value).toBe('101500');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows no figure while amounts are hidden', () => {
    mockHide = true;
    for (const n of fields(sheet())) expect(n.props.placeholder).toContain('••••');
  });
});

describe('InvestmentPanel actions', () => {
  const panel = (extra: object = {}) =>
    render(
      <InvestmentPanel
        account={fund}
        valuations={[]}
        nextSip={null}
        masked={false}
        onUpdate={jest.fn()}
        onEdit={jest.fn()}
        {...extra}
      />
    );
  const buttons = (tree: ReactTestRenderer) =>
    tree.root.findAll((n) => typeof n.props.title === 'string' && typeof n.props.onPress === 'function');

  it('adds Add a SIP and Withdraw only when they are given', () => {
    expect(buttons(panel()).map((b) => b.props.title)).toEqual(['Update value']);
    const onWithdraw = jest.fn();
    const onAddSip = jest.fn();
    const tree = panel({ onWithdraw, onAddSip });
    expect(buttons(tree).map((b) => b.props.title)).toEqual(['Update value', 'Add a SIP', 'Withdraw']);
    act(() =>
      buttons(tree)
        .find((b) => b.props.title === 'Withdraw')!
        .props.onPress()
    );
    act(() =>
      buttons(tree)
        .find((b) => b.props.title === 'Add a SIP')!
        .props.onPress()
    );
    expect(onWithdraw).toHaveBeenCalled();
    expect(onAddSip).toHaveBeenCalled();
  });

  it('keeps actions above the history and reveals older editable rows in batches', () => {
    const onEdit = jest.fn();
    const valuations = Array.from({ length: 10 }, (_, index) => ({
      id: String(index),
      date: `2025-10-${20 - index}`,
      valueMinor: 1000,
      investedMinor: 900,
      gainMinor: 100,
    }));
    const tree = panel({ valuations, onEdit });
    const history = () =>
      tree.root.findAll(
        (n) => n.props.accessibilityLabel?.startsWith('Edit the value from') && n.props.onPress
      );
    expect(history()).toHaveLength(8);
    const ordered = tree.root.findAll(
      (n) => (n.props.title === 'Update value' || n === history()[0]) && n.props.onPress
    );
    expect(ordered[0].props.title).toBe('Update value');
    act(() =>
      buttons(tree)
        .find((b) => b.props.title === 'Show older updates')!
        .props.onPress()
    );
    expect(history()).toHaveLength(10);
    act(() => history()[9].props.onPress());
    expect(onEdit).toHaveBeenCalledWith(valuations[9]);
    expect(buttons(tree).some((b) => b.props.title === 'Show older updates')).toBe(false);
  });
});
