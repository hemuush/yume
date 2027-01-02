/** The pieces around the Investments page: Plan's card, the chart, and the Update values list. */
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
jest.mock('./UpdateValueSheet', () => ({
  UpdateValueSheet: (p: { account: { id: string }; onSaved: () => void; onClose: () => void }) =>
    require('react').createElement(require('react-native').Text, {
      testID: `editing-${p.account.id}`,
      onPress: p.onSaved,
    }),
}));

import { PortfolioChart } from './PortfolioChart';
import { UpdateValuesSheet } from './UpdateValuesSheet';
import { InvestmentsHero } from './InvestmentsHero';
import { InvestmentPanel } from './InvestmentPanel';
import { buildPortfolio } from '@/lib/portfolio';
import type { Account } from '@/types';
import { formatMoney } from '@/lib/money';
import { ShowMoreButton } from '@/components/ShowMoreButton';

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
});

describe('InvestmentsHero', () => {
  it('says a loss once: the word, with no minus sign as well', () => {
    const lost = inv('lost', 'Fund', 90_000_00, TODAY, -10_000_00);
    const tree = render(
      <InvestmentsHero
        portfolio={buildPortfolio([lost], 'INR', TODAY)}
        rate={null}
        currency="INR"
        trend={null}
      />
    );
    expect(texts(tree)).toEqual(expect.arrayContaining(['Loss', inr(10_000_00)]));
  });

  it.each([30, -30])('reads a gain of %i paise as plain zero, not as up or down', (gain) => {
    const tree = render(
      <InvestmentsHero
        portfolio={buildPortfolio([inv('flat', 'Fund', 100_000_00, TODAY, gain)], 'INR', TODAY)}
        rate={null}
        currency="INR"
        trend={null}
      />
    );
    expect(texts(tree)).toEqual(expect.arrayContaining(['Gain', inr(0)]));
  });
});

describe('PortfolioChart', () => {
  const points = [
    { date: '2026-04-01', valueMinor: 100_000_00, putInMinor: 90_000_00 },
    { date: '2026-10-01', valueMinor: 120_000_00, putInMinor: 100_000_00 },
  ];
  const chips = <Text>1M</Text>;
  it('says when a range has nothing in it, and keeps the range chips', () => {
    const tree = render(
      <PortfolioChart
        points={points.slice(0, 1)}
        currency="INR"
        masked={false}
        color="#000"
        controls={chips}
      />
    );
    expect(texts(tree)).toEqual(expect.arrayContaining(['Nothing changed in this range.', '1M']));
  });
  it('leaves the range chips outside the picture, so a screen reader can reach them', () => {
    const tree = render(
      <PortfolioChart points={points} currency="INR" masked={false} color="#000" controls={chips} />
    );
    const picture = tree.root.findAll((n) => n.props.accessibilityRole === 'image')[0];
    expect(picture.findAll((n) => n.props.children === '1M')).toHaveLength(0);
    expect(texts(tree)).toContain('1M');
  });
  it('describes itself in words, and hides the figures when masked', () => {
    const open = render(
      <PortfolioChart points={points} currency="INR" masked={false} color="#000" controls={chips} />
    );
    const label = open.root.find((n) => n.props.accessibilityRole === 'image').props.accessibilityLabel;
    expect(label).toContain(inr(120_000_00));
    const hidden = render(
      <PortfolioChart points={points} currency="INR" masked color="#000" controls={chips} />
    );
    expect(
      hidden.root.find((n) => n.props.accessibilityRole === 'image').props.accessibilityLabel
    ).not.toContain(inr(120_000_00));
  });
  it('reads the update nearest a touch on the portfolio chart', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <PortfolioChart points={points} currency="INR" masked={false} color="#000" controls={null} />
      );
    });
    const chart = tree.root.findAll((n) => n.props.accessibilityRole === 'image')[0];
    act(() => chart.props.onLayout({ nativeEvent: { layout: { width: 300 } } }));
    const touch = tree.root.find((n) => typeof n.props.onPick === 'function');
    act(() => touch.props.onPick(0));
    expect(JSON.stringify(tree.toJSON())).toContain('put in');
    act(() => tree.unmount());
  });
});

describe('UpdateValuesSheet', () => {
  const holdings = () => buildPortfolio([fund, gold, never], 'INR', TODAY).holdings;
  const rows = (tree: ReactTestRenderer) =>
    tree.root.findAll((n) => n.props.icon && n.props.label && n.props.onPress);

  it('lists the oldest value first, with never-updated ones before them', () => {
    const tree = render(
      <UpdateValuesSheet visible holdings={holdings()} onClose={jest.fn()} onChanged={jest.fn()} />
    );
    expect(rows(tree).map((r) => r.props.label)).toEqual(['Fresh fund', 'Gold', 'Nifty 50']);
    expect(texts(tree).some((t) => t.includes('No update yet'))).toBe(true);
  });

  it('ticks a holding once its value is saved and tells the page to reload', () => {
    const changed = jest.fn();
    const tree = render(
      <UpdateValuesSheet visible holdings={holdings()} onClose={jest.fn()} onChanged={changed} />
    );
    act(() =>
      rows(tree)
        .find((r) => r.props.label === 'Gold')!
        .props.onPress()
    );
    act(() => tree.root.findByProps({ testID: 'editing-gold' }).props.onPress());
    expect(changed).toHaveBeenCalledTimes(1);
    // The reloaded holding says how old the value is: one given for an earlier day is not from today.
    const goldAfterReload = (ageDays: number) => {
      act(() =>
        tree.update(
          <UpdateValuesSheet
            visible
            holdings={holdings().map((x) => (x.id === 'gold' ? { ...x, ageDays } : x))}
            onClose={jest.fn()}
            onChanged={changed}
          />
        )
      );
      return rows(tree).find((r) => r.props.label === 'Gold')!.props;
    };
    expect(goldAfterReload(0)).toMatchObject({
      icon: 'check',
      sub: expect.stringContaining('Updated today'),
    });
    expect(goldAfterReload(5)).toMatchObject({ icon: 'check', sub: expect.stringContaining('5 days old') });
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
    expect(history()[0].props.accessibilityValue.text).toBe('₹10, +₹1');
    const ordered = tree.root.findAll(
      (n) => (n.props.title === 'Update value' || n === history()[0]) && n.props.onPress
    );
    expect(ordered).toContain(history()[0]);
    expect(ordered[0].props.title).toBe('Update value');
    act(() => tree.root.findByType(ShowMoreButton).props.onPress());
    expect(history()).toHaveLength(10);
    act(() => history()[9].props.onPress());
    expect(onEdit).toHaveBeenCalledWith(valuations[9]);
    expect(tree.root.findAllByType(ShowMoreButton)).toHaveLength(0);
  });
});

describe('InvestmentPanel figures', () => {
  it.each([30, -30])('draws a gain of %i paise as zero, with no sign or trend arrow', (gain) => {
    const account = inv('flat', 'Fund', 100_000_00, TODAY, gain);
    const tree = render(
      <InvestmentPanel
        account={account}
        valuations={[
          {
            id: 'v',
            date: TODAY,
            valueMinor: 100_000_00,
            investedMinor: 100_000_00,
            gainMinor: gain,
          } as never,
        ]}
        nextSip={null}
        masked={false}
        onUpdate={() => {}}
        onEdit={() => {}}
      />
    );
    expect(texts(tree)).toContain(inr(0));
    expect(texts(tree).filter((t) => /^[+−]/.test(t))).toEqual([]);
    const names = tree.root.findAll((n) => typeof n.props.name === 'string').map((n) => n.props.name);
    expect(names).not.toContain('trending-up');
    expect(names).not.toContain('trending-down');
  });
});
