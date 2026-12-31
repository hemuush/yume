/** "Is there anything left in it?", asked before money out of an investment is saved. Made-up figures. */
import { Text } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.setTimeout(30000);
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ title, visible, children, footer }: any) => {
    const R = require('react');
    const { View, Text: T } = require('react-native');
    return R.createElement(
      View,
      { testID: 'sheet', visible },
      R.createElement(T, null, title),
      children,
      footer
    );
  },
}));
jest.mock('@/components/AmountField', () => ({
  AmountField: (all: { error?: string | null }) => {
    const render = (p: object) => require('react').createElement(require('react-native').View, p);
    return require('@/test-support/withFieldError').withFieldError(all, render(all as never));
  },
}));
jest.mock('@/components/SheetTabs', () => ({
  SheetTabs: (p: object) =>
    require('react').createElement(require('react-native').View, { testID: 'tabs', ...p }),
}));
let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHide }) }));

import { WithdrawalSheet } from './WithdrawalSheet';
import { useWithdrawalAsk, type WithdrawalAnswer } from './useWithdrawalAsk';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';
import { formatMoney } from '@/lib/money';
import type { WithdrawalAsk } from '@/lib/withdrawal';
import type { Account } from '@/types';
import type { Staged } from '@/types/entry';

const today = toLocalIsoDate(new Date());
const fund = (over: object = {}, inv: object = {}) =>
  ({
    id: 'fund',
    name: 'Parag Parikh Flexi Cap Fund Direct Growth Plan',
    type: 'savings',
    currency: 'INR',
    currentBalanceMinor: 10_000_000,
    ...over,
    investment: { units: 100, valuedAt: addDaysToIsoDate(today, -5), ...inv },
  }) as unknown as Account;
const ask = (over: Partial<WithdrawalAsk> = {}): WithdrawalAsk => ({
  account: fund(),
  amountMinor: 4_000_000,
  valueMinor: 10_000_000,
  rowId: 'r1',
  ...over,
});

let trees: ReactTestRenderer[] = [];
afterEach(() => {
  act(() => trees.forEach((t) => t.unmount()));
  trees = [];
  mockHide = false;
});
function render(question: WithdrawalAsk = ask()) {
  const onAnswer = jest.fn<void, [WithdrawalAnswer]>();
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<WithdrawalSheet ask={question} onAnswer={onAnswer} />);
  });
  trees.push(r);
  return { r, onAnswer };
}
const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));
const press = (r: ReactTestRenderer, title: string) =>
  act(() => r.root.find((n) => n.props.title === title && !!n.props.onPress).props.onPress());
const field = (r: ReactTestRenderer, label: string) =>
  r.root.findAllByProps({ label }).find((n) => n.props.onChangeText)!;
const type = (r: ReactTestRenderer, label: string, value: string) =>
  act(() => field(r, label).props.onChangeText(value));
const tab = (r: ReactTestRenderer, value: 'part' | 'all') =>
  act(() => r.root.findByProps({ testID: 'tabs' }).props.onChange(value));

it('takes what is left and the units left', () => {
  const { r, onAnswer } = render();
  expect(texts(r)).toContain('Taking out ₹40,000');
  expect(texts(r).some((t) => t.startsWith('Is there anything left in Parag Parikh'))).toBe(true);
  type(r, 'What is left worth?', '61000.5');
  type(r, 'Units left', '60.1234');
  press(r, 'Save');
  expect(onAnswer).toHaveBeenCalledWith({ left: { valueMinor: 6_100_050, units: 60.1234 } });
});

it('fills the expected rest in one tap, and clears an old unit count left blank', () => {
  const { r, onAnswer } = render();
  act(() => r.root.find((n) => n.props.label === 'Use ₹60,000' && !!n.props.onPress).props.onPress());
  expect(field(r, 'What is left worth?').props.value).toBe('60000');
  press(r, 'Save');
  expect(onAnswer).toHaveBeenCalledWith({ left: { valueMinor: 6_000_000, units: null } });
});

it('asks for the value, or good units, and lets the message go with a change of mind', () => {
  const { r, onAnswer } = render();
  press(r, 'Save');
  expect(texts(r)).toContain('Enter what is left of it, or choose Sold all');
  tab(r, 'all');
  expect(texts(r)).not.toContain('Enter what is left of it, or choose Sold all');
  tab(r, 'part');
  for (const bad of ['abc', '-1']) {
    type(r, 'What is left worth?', bad);
    press(r, 'Save');
  }
  type(r, 'What is left worth?', '10');
  type(r, 'Units left', '-2');
  press(r, 'Save');
  expect(texts(r)).toContain('Enter the units left, or leave it blank');
  expect(onAnswer).not.toHaveBeenCalled();
});

it('starts on Sold all when all of it is taken out, with nothing to type', () => {
  const { r, onAnswer } = render(ask({ amountMinor: 10_000_000 }));
  expect(r.root.findByProps({ testID: 'tabs' }).props.value).toBe('all');
  press(r, 'Save');
  expect(onAnswer).toHaveBeenCalledWith({ left: { valueMinor: 0, units: 0 } });
});

it('has no units to ask about in a deposit, and may be answered later', () => {
  const { r, onAnswer } = render(ask({ account: fund({}, { units: null }) }));
  expect(r.root.findAllByProps({ label: 'Units left' })).toHaveLength(0);
  press(r, 'Update it later');
  expect(onAnswer).toHaveBeenCalledWith({ left: null });
});

it('must be answered when more is taken out than it was worth, and names no worth while amounts are hidden', () => {
  const over = ask({ amountMinor: 12_000_000 });
  const shown = render(over).r;
  expect(
    texts(shown).some((t) => t.includes(`was last worth ${formatMoney(10_000_000)}, less than this`))
  ).toBe(true);
  expect(shown.root.findAllByProps({ title: 'Update it later' })).toHaveLength(0);
  mockHide = true;
  const hidden = render(over).r;
  expect(texts(hidden).join(' ')).not.toContain(formatMoney(10_000_000));
  expect(render().r.root.findAll((n) => String(n.props.label).startsWith('Use '))).toHaveLength(0);
});

describe('useWithdrawalAsk', () => {
  let hook!: ReturnType<typeof useWithdrawalAsk>;
  function Probe() {
    hook = useWithdrawalAsk();
    return null;
  }
  const row = (id: string, accountId: string) =>
    ({
      id,
      kind: 'transaction',
      type: 'transfer',
      accountId,
      toAccountId: 'bank',
      amountMinor: 100,
      date: today,
    }) as unknown as Staged;
  const accounts = [fund(), fund({ id: 'gold', name: 'Gold' })];
  beforeEach(() => {
    act(() => {
      trees.push(create(<Probe />));
    });
  });

  it('asks about one investment at a time and puts each answer on its own entry', async () => {
    let out!: Promise<Staged[] | null>;
    act(() => {
      out = hook.askWithdrawals([row('a', 'fund'), row('b', 'gold')], accounts);
    });
    expect(hook.withdrawal?.account.id).toBe('fund');
    await act(async () => hook.answerWithdrawal({ left: { valueMinor: 5 } }));
    expect(hook.withdrawal?.account.id).toBe('gold');
    await act(async () => {
      hook.answerWithdrawal({ left: null });
      // A second tap on the same sheet answers nothing more.
      hook.answerWithdrawal(null);
    });
    expect(hook.withdrawal).toBeNull();
    const [a, b] = (await out) as { holdingsLeft?: unknown[] }[];
    expect(a.holdingsLeft).toEqual([{ accountId: 'fund', valueMinor: 5 }]);
    expect(b.holdingsLeft).toBeUndefined();
  });

  it('saves nothing when put away, and asks nothing about other entries', async () => {
    let out!: Promise<Staged[] | null>;
    act(() => {
      out = hook.askWithdrawals([row('a', 'fund')], accounts);
    });
    await act(async () => hook.answerWithdrawal(null));
    expect(await out).toBeNull();
    const plain = [row('c', 'bank')];
    expect(await hook.askWithdrawals(plain, accounts)).toBe(plain);
  });
});
