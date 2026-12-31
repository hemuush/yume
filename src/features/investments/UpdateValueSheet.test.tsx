/**
 * Updating a tracked account's worth: the estimate chip fills the account's figure, saving adds/edits the
 * update, empty or bad values are refused, delete offers undo. Made-up figures.
 */
import { Text, TextInput } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.setTimeout(30000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/components/ModalSheet', () => {
  const { View, Pressable: P } = require('react-native');
  return {
    ModalSheet: ({ children, footer }: any) => (
      <View>
        {children}
        {footer}
      </View>
    ),
    SheetFooter: ({ children, onDelete }: any) => (
      <View>
        {onDelete && <P accessibilityLabel="Delete this value" onPress={onDelete} />}
        {children}
      </View>
    ),
  };
});
jest.mock('@/components/DateField', () => ({ DateField: () => null }));
jest.mock('@/features/shared/DraftFigure', () => ({ DraftFigure: () => null }));
jest.mock('@/lib/haptics', () => ({ haptics: { confirm: jest.fn(), tap: jest.fn(), warn: jest.fn() } }));
const mockShowUndo = jest.fn();
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: mockShowUndo }) }));
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: false, toggleHideAmounts: jest.fn() }),
}));
jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ accent: '#8CCED6', dot: '#8CCED6' }) }));
// Confirm dialogs are answered with their action button.
jest.mock('@/components/AppDialog', () => ({
  showAlert: (_t: string, _m: string, buttons?: { onPress?: () => void }[]) => buttons?.[1]?.onPress?.(),
}));
jest.mock('@/db/valuations', () => ({
  addValuation: jest.fn(async () => ({})),
  updateValuation: jest.fn(async () => ({})),
  deleteValuation: jest.fn(async () => ({ table: 'account_valuations', row: {} })),
  restoreValuation: jest.fn(async () => undefined),
}));

import { UpdateValueSheet } from './UpdateValueSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { addValuation, updateValuation, deleteValuation, restoreValuation } from '@/db/valuations';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';
import { dayMonthMaybeYear } from '@/lib/dateLabels';
import type { Account } from '@/types';

const account = {
  id: 'fund',
  name: 'Index fund',
  type: 'savings',
  currency: 'INR',
  archived: false,
  currentBalanceMinor: 4_456_000,
  investment: {
    investedMinor: 4_200_000,
    takenOutMinor: 0,
    gainMinor: 256_000,
    valuedAt: '2026-09-28',
    lastValueMinor: 4_306_000,
  },
} as unknown as Account;

const today = toLocalIsoDate(new Date());

function render(props: Partial<React.ComponentProps<typeof UpdateValueSheet>> = {}) {
  const onSaved = jest.fn();
  const onDeleted = jest.fn();
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <UpdateValueSheet
        account={account}
        visible
        onClose={jest.fn()}
        onSaved={onSaved}
        onDeleted={onDeleted}
        {...props}
      />
    );
  });
  return { r, onSaved, onDeleted };
}

const shown = (r: ReactTestRenderer) =>
  r.root
    .findAllByType(Text)
    .map((t) => [t.props.children].flat().join(''))
    .join(' | ');
const press = (r: ReactTestRenderer, label: string) =>
  act(() => {
    r.root.findByProps({ accessibilityLabel: label }).props.onPress();
  });
const save = async (r: ReactTestRenderer) => {
  const btn = r.root.findAllByType(PrimaryButton)[0];
  await act(async () => {
    btn.props.onPress();
  });
};
const type = (r: ReactTestRenderer, text: string) =>
  act(() => {
    r.root.findAllByType(TextInput)[0].props.onChangeText(text);
  });

describe('UpdateValueSheet', () => {
  it('offers the accounts own figure as the estimate and explains it', () => {
    const { r } = render();
    expect(shown(r)).toContain('Use ₹44,560');
    expect(shown(r)).toContain('Your last update plus the ₹1,500 you’ve put in since.');
    press(r, 'Use the estimate ₹44,560');
    expect(r.root.findAllByType(TextInput)[0].props.value).toBe('44560');
  });

  it('counts what moved after a value typed in earlier the same day', () => {
    const investment = { ...account.investment!, valuedAt: today };
    const { r } = render({
      account: { ...account, investment, currentBalanceMinor: 4_006_000 } as Account,
    });
    expect(shown(r)).toContain('Use ₹40,060');
    expect(shown(r)).toContain('Your last update minus the ₹3,000 you’ve taken out since.');
  });

  it('offers no estimate when more was taken out than the last update said it was worth', () => {
    const { r } = render({ account: { ...account, currentBalanceMinor: -40_000 } as Account });
    expect(shown(r)).not.toContain('Use ');
  });

  it('shows how the gain changes once a value is typed', () => {
    const { r } = render();
    type(r, '45000');
    expect(shown(r)).toContain('Gain was +₹2,560, becomes +₹3,000 · +7.1%');
  });

  it('refuses an empty value', async () => {
    const { r, onSaved } = render();
    await save(r);
    expect(shown(r)).toContain('Enter what it is worth');
    expect(addValuation).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('saves units times price when no value was typed', async () => {
    const { r, onSaved } = render();
    const field = (label: string) =>
      r.root.find((n) => n.props.label === label && typeof n.props.onChangeText === 'function');
    act(() => field('Units held').props.onChangeText('100'));
    act(() => field('Price per unit').props.onChangeText('450.5'));
    await save(r);
    expect(addValuation).toHaveBeenCalledWith('fund', { date: today, valueMinor: 4_505_000, units: 100 });
    expect(onSaved).toHaveBeenCalled();
  });

  it('saves a new value as of today', async () => {
    const { r, onSaved } = render();
    expect(shown(r)).toContain('What is it worth today?');
    type(r, '44560');
    await save(r);
    expect(addValuation).toHaveBeenCalledWith('fund', { date: today, valueMinor: 4_456_000 });
    expect(onSaved).toHaveBeenCalled();
  });

  it('edits an earlier update instead of adding one', async () => {
    const valuation = {
      id: 'v1',
      accountId: 'fund',
      date: '2026-09-28',
      valueMinor: 4_306_000,
      investedMinor: 4_050_000,
      takenOutMinor: 0,
      gainMinor: 256_000,
    };
    const { r, onSaved } = render({ valuation });
    expect(r.root.findAllByType(TextInput)[0].props.value).toBe('43060');
    // It asks about that day, not about today.
    expect(shown(r)).toContain(`What was it worth on ${dayMonthMaybeYear('2026-09-28')}?`);
    expect(shown(r)).not.toContain('today');
    type(r, '43500');
    await save(r);
    expect(updateValuation).toHaveBeenCalledWith('v1', { date: '2026-09-28', valueMinor: 4_350_000 });
    expect(addValuation).not.toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalled();
  });

  it('deletes an update and offers undo that restores it', async () => {
    const valuation = {
      id: 'v1',
      accountId: 'fund',
      date: '2026-09-28',
      valueMinor: 4_306_000,
      investedMinor: 4_050_000,
      takenOutMinor: 0,
      gainMinor: 256_000,
    };
    const { r, onSaved, onDeleted } = render({ valuation });
    await act(async () => {
      r.root.findByProps({ accessibilityLabel: 'Delete this value' }).props.onPress();
    });
    expect(deleteValuation).toHaveBeenCalledWith('v1');
    expect(onDeleted).toHaveBeenCalled();
    expect(mockShowUndo).toHaveBeenCalledTimes(1);
    await act(async () => {
      await mockShowUndo.mock.calls[0][1]();
    });
    expect(restoreValuation).toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalled();
  });
});

describe('units times price', () => {
  const labelled = (r: ReactTestRenderer, label: string) =>
    r.root.findAll((n) => n.props.label === label && typeof n.props.onChangeText === 'function')[0];

  it('works out the value from the units and the price, and fills it on one tap', () => {
    const { r } = render();
    act(() => labelled(r, 'Units held').props.onChangeText('100'));
    act(() => labelled(r, 'Price per unit').props.onChangeText('445.6'));
    expect(shown(r)).toContain('Use ₹44,560');
    press(r, 'Use units times price, ₹44,560');
    expect(r.root.findAllByType(TextInput)[0].props.value).toBe('44560');
  });

  it('remembers the units when the value is saved', async () => {
    const { r } = render();
    act(() => labelled(r, 'Units held').props.onChangeText('123.456'));
    type(r, '44560');
    await save(r);
    expect(addValuation).toHaveBeenCalledWith('fund', expect.objectContaining({ units: 123.456 }));
  });

  it('starts with the remembered units and does not save them again unchanged', async () => {
    const withUnits = {
      ...account,
      investment: { ...account.investment!, units: 100 },
    } as Account;
    const { r } = render({ account: withUnits });
    expect(labelled(r, 'Units held').props.value).toBe('100');
    type(r, '44560');
    await save(r);
    expect(addValuation).toHaveBeenCalledWith('fund', { date: today, valueMinor: 4456000 });
  });

  it('is not offered for a fixed deposit', () => {
    const fd = { ...account, investment: { ...account.investment!, kind: 'fixed_deposit' } } as Account;
    const { r } = render({ account: fd });
    expect(r.root.findAll((n) => n.props.label === 'Units held')).toHaveLength(0);
  });
});

describe('deposit estimate', () => {
  it('offers the grown value as the estimate, and says how it was worked out', () => {
    const fd = {
      ...account,
      currentBalanceMinor: 1_000_000_00,
      interestRateAnnualBp: 700,
      investment: {
        investedMinor: 1_000_000_00,
        takenOutMinor: 0,
        gainMinor: 0,
        valuedAt: '2020-01-01',
        lastValueMinor: 1_000_000_00,
        kind: 'fixed_deposit',
        maturityDate: null,
      },
    } as unknown as Account;
    const { r } = render({ account: fd });
    expect(shown(r)).toContain('grown at 7% a year');
    expect(shown(r)).toContain('An estimate: use your bank’s figure when you have it.');
    // What it has grown to, not the old figure.
    const offered = Number(/Use ₹([\d,]+)/.exec(shown(r))![1].replace(/,/g, ''));
    expect(offered).toBeGreaterThan(1_000_000);
  });

  it('says "1 day", not "1 days", when the last update was yesterday', () => {
    const yesterday = addDaysToIsoDate(today, -1);
    const fd = {
      ...account,
      currentBalanceMinor: 1_000_000_00,
      interestRateAnnualBp: 700,
      investment: {
        investedMinor: 1_000_000_00,
        takenOutMinor: 0,
        gainMinor: 0,
        valuedAt: yesterday,
        lastValueMinor: 1_000_000_00,
        kind: 'fixed_deposit',
        maturityDate: null,
      },
    } as unknown as Account;
    const { r } = render({ account: fd });
    expect(shown(r)).toContain('a year for 1 day.');
  });
});
