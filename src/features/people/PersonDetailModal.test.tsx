import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useFocusEffect: (fn: () => void) => require('react').useEffect(fn, [fn]),
}));
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: any) => (
    <>
      {children}
      {footer}
    </>
  ),
}));
jest.mock('@/features/shared/DraftFigure', () => ({
  DraftFigure: (props: any) =>
    require('react').createElement(require('react-native').View, { testID: 'balance', ...props }),
}));
jest.mock('@/components/AmountField', () => ({
  AmountField: (all: { error?: string | null }) => {
    const render = (props: any) =>
      require('react').createElement(require('react-native').View, { testID: 'amount', ...props });
    return require('@/test-support/withFieldError').withFieldError(all, render(all as never));
  },
}));
jest.mock('@/components/DateField', () => ({ DateField: () => null }));
jest.mock('@/components/ActionSheet', () => ({ ActionSheet: () => null }));
const mockShowUndo = jest.fn();
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: mockShowUndo }) }));
jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ accent: '#A6B4F2' }) }));
jest.mock('@/db/settings', () => ({ getCachedCurrency: () => 'INR' }));
jest.mock('@/db/people', () => ({
  getPersonLedger: jest.fn(),
  addLedgerEntry: jest.fn(),
  recordMoneyGivenToPerson: jest.fn(),
  recordMoneyReceivedFromPerson: jest.fn(),
  deleteLedgerEntry: jest.fn(),
  restoreLedgerEntry: jest.fn(),
  updateLedgerEntry: jest.fn(),
  undoLedgerEntryEdit: jest.fn(),
}));
jest.mock('@/db/ledger', () => ({
  listAccounts: jest.fn(async () => []),
  listCategories: jest.fn(async () => []),
}));
jest.mock('@/db/loans', () => ({ listLoansForPerson: jest.fn(async () => []) }));

import { PersonDetailModal } from './PersonDetailModal';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ModalSheet } from '@/components/ModalSheet';
import { SheetTabs } from '@/components/SheetTabs';
import {
  getPersonLedger,
  addLedgerEntry,
  recordMoneyGivenToPerson,
  recordMoneyReceivedFromPerson,
  deleteLedgerEntry,
  updateLedgerEntry,
  undoLedgerEntryEdit,
} from '@/db/people';
import { EditLedgerEntrySheet } from './EditLedgerEntrySheet';
import { Chip } from '@/components/Chip';
import { listAccounts, listCategories } from '@/db/ledger';
import { listLoansForPerson } from '@/db/loans';
import { router } from 'expo-router';

const ledger = [
  {
    id: 'entry',
    personId: 'person',
    amountMinor: 120000,
    date: '2026-10-09',
    note: 'Dinner',
    currency: 'INR',
  },
];
const trees: ReactTestRenderer[] = [];
const person = { id: 'person', name: 'Friend', balanceMinor: 120000 } as any;
async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<PersonDetailModal person={person} onClose={jest.fn()} onChanged={jest.fn()} />);
  });
  trees.push(tree);
  return tree;
}
const button = (tree: ReactTestRenderer, title: string) =>
  tree.root.findAllByType(PrimaryButton).find((node) => node.props.title === title)!;

beforeEach(() => {
  jest.clearAllMocks();
  (getPersonLedger as jest.Mock).mockResolvedValue(ledger);
  (addLedgerEntry as jest.Mock).mockResolvedValue(undefined);
});
afterEach(() => act(() => trees.splice(0).forEach((tree) => tree.unmount())));

it('keeps the known balance while loading, and blocks settlement until details arrive', async () => {
  let resolve!: (value: unknown) => void;
  (getPersonLedger as jest.Mock).mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  const tree = await render();
  expect(tree.root.findByProps({ testID: 'balance' }).props.kicker).toBe('Owes you');
  expect(tree.root.findByProps({ testID: 'balance' }).props.figure).toContain('1,200');
  expect(button(tree, 'They repaid').props.disabled).toBe(true);
  await act(async () => {
    resolve(ledger);
  });
  expect(button(tree, 'They repaid').props.disabled).toBe(false);
});

it('keeps the balance on a failed fetch and recovers through Retry', async () => {
  (getPersonLedger as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  const tree = await render();
  expect(tree.root.findByProps({ testID: 'balance' }).props.figure).toContain('1,200');
  expect(button(tree, 'They repaid').props.disabled).toBe(true);
  await act(async () => {
    await button(tree, 'Retry').props.onPress();
  });
  expect(button(tree, 'They repaid').props.disabled).toBe(false);
});

it('uses a history-only footer and preserves the settlement controls on returning', async () => {
  const tree = await render();
  act(() => tree.root.findByType(SheetTabs).props.onChange('history'));
  expect(tree.root.findAllByType(PrimaryButton).map((n) => n.props.title)).toEqual(['Settle up']);
  act(() => tree.root.findByType(SheetTabs).props.onChange('settle'));
  expect(button(tree, 'They owe more')).toBeDefined();
  expect(button(tree, 'They repaid')).toBeDefined();
});

it('records only once when settlement is tapped twice before rendering', async () => {
  let finish!: () => void;
  (addLedgerEntry as jest.Mock).mockImplementation(
    () =>
      new Promise<void>((done) => {
        finish = done;
      })
  );
  const tree = await render();
  act(() => tree.root.findByProps({ testID: 'amount' }).props.onChangeText('100'));
  const press = button(tree, 'They repaid').props.onPress;
  let first!: Promise<void>;
  act(() => {
    first = press();
    void press();
  });
  expect(addLedgerEntry).toHaveBeenCalledTimes(1);
  expect(addLedgerEntry).toHaveBeenCalledWith(
    expect.objectContaining({ amountMinor: -10000, personId: 'person' })
  );
  await act(async () => {
    finish();
    await first;
  });
});

it('offers settlement from the history tab', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<PersonDetailModal person={person} onClose={jest.fn()} onChanged={jest.fn()} />);
  });
  trees.push(tree);
  act(() => tree.root.findByType(SheetTabs).props.onChange('history'));
  expect(button(tree, 'They repaid')).toBeUndefined();
  act(() => button(tree, 'Settle up').props.onPress());
  expect(tree.root.findByType(SheetTabs).props.value).toBe('settle');
  expect(button(tree, 'They repaid')).toBeDefined();
});

describe('recording money with an account', () => {
  const bank = { id: 'bank', name: 'SBI', currency: 'INR', type: 'bank' };
  const categories = [
    { id: 'misc', kind: 'expense', name: 'Miscellaneous', isSystem: false },
    { id: 'ff-out', kind: 'expense', name: 'Friends & Family', isSystem: true },
    { id: 'other-in', kind: 'income', name: 'Other Income', isSystem: false },
    { id: 'ff-in', kind: 'income', name: 'Friends & Family', isSystem: true },
  ];
  async function renderWithAccount() {
    (listAccounts as jest.Mock).mockResolvedValue([bank]);
    (listCategories as jest.Mock).mockResolvedValue(categories);
    const tree = await render();
    act(() => tree.root.findByProps({ testID: 'amount' }).props.onChangeText('250'));
    const chip = (label: string) => tree.root.findAllByType(Chip).find((c) => c.props.label === label)!;
    return { tree, chip };
  }

  it('files money you gave under the Friends & Family expense category, taken from that account', async () => {
    const { tree, chip } = await renderWithAccount();
    act(() => chip('SBI').props.onPress());
    await act(async () => {
      await button(tree, 'They owe more').props.onPress();
    });
    expect(recordMoneyGivenToPerson).toHaveBeenCalledWith(
      expect.objectContaining({
        personId: 'person',
        accountId: 'bank',
        categoryId: 'ff-out',
        amountMinor: 25000,
      })
    );
    expect(addLedgerEntry).not.toHaveBeenCalled();
  });

  it('files money you got back under the Friends & Family income category, added to that account', async () => {
    const { tree, chip } = await renderWithAccount();
    act(() => chip('SBI').props.onPress());
    await act(async () => {
      await button(tree, 'They repaid').props.onPress();
    });
    expect(recordMoneyReceivedFromPerson).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: 'bank', categoryId: 'ff-in', amountMinor: 25000 })
    );
    expect(addLedgerEntry).not.toHaveBeenCalled();
  });

  it('only adjusts the balance, signed, when no cash moved', async () => {
    const { tree, chip } = await renderWithAccount();
    act(() => chip('Balance only').props.onPress());
    await act(async () => {
      await button(tree, 'They owe more').props.onPress();
    });
    expect(addLedgerEntry).toHaveBeenLastCalledWith(
      expect.objectContaining({ personId: 'person', amountMinor: 25000 })
    );
    expect(recordMoneyGivenToPerson).not.toHaveBeenCalled();
  });

  it('refuses, and says why, when the Friends & Family category is missing, instead of misfiling it', async () => {
    (listAccounts as jest.Mock).mockResolvedValue([bank]);
    (listCategories as jest.Mock).mockResolvedValue([categories[0]]); // only an unrelated expense category
    const tree = await render();
    act(() => tree.root.findByProps({ testID: 'amount' }).props.onChangeText('250'));
    act(() =>
      tree.root
        .findAllByType(Chip)
        .find((c) => c.props.label === 'SBI')!
        .props.onPress()
    );
    await act(async () => {
      await button(tree, 'They repaid').props.onPress();
    });
    expect(recordMoneyReceivedFromPerson).not.toHaveBeenCalled();
    expect(recordMoneyGivenToPerson).not.toHaveBeenCalled();
    const shown = tree.root
      .findAll((n) => typeof n.props.children === 'string')
      .map((n) => n.props.children as string);
    expect(
      shown.some((t) => t.includes('Friends & Family') && t.includes('income') && t.includes('missing'))
    ).toBe(true);
  });

  it('asks for a valid amount, and records nothing, when it is empty or zero', async () => {
    const tree = await render();
    for (const value of ['', '0']) {
      act(() => tree.root.findByProps({ testID: 'amount' }).props.onChangeText(value));
      await act(async () => {
        await button(tree, 'They repaid').props.onPress();
      });
      const shown = tree.root
        .findAll((n) => typeof n.props.children === 'string')
        .map((n) => n.props.children);
      expect(shown).toContain('Enter a valid amount');
    }
    expect(addLedgerEntry).not.toHaveBeenCalled();
  });
});

it('says what is wrong under the amount it is about, and only there', async () => {
  const tree = await render();
  await act(async () => {
    await button(tree, 'They repaid').props.onPress();
  });
  const said = (n: ReactTestInstance) =>
    n.findAll((c) => typeof c.type === 'string' && c.props.children === 'Enter a valid amount').length;
  expect(said(tree.root)).toBe(1);
  expect(said(tree.root.findAll((n) => n.props.balanceMinor !== undefined)[0])).toBe(1);
});

it('shows only the pressed button as saving', async () => {
  let finish!: () => void;
  (addLedgerEntry as jest.Mock).mockImplementation(() => new Promise<void>((done) => (finish = done)));
  const tree = await render();
  act(() => tree.root.findByProps({ testID: 'amount' }).props.onChangeText('100'));
  let saving!: Promise<void>;
  act(() => {
    saving = button(tree, 'They repaid').props.onPress();
  });
  expect(button(tree, 'Saving…').props.loading).toBe(true);
  expect(button(tree, 'They owe more').props).toMatchObject({ loading: false, disabled: true });
  await act(async () => {
    finish();
    await saving;
  });
});

it('opens the very loan that was tapped', async () => {
  (listLoansForPerson as jest.Mock).mockResolvedValueOnce([
    {
      id: 'l1',
      direction: 'lent',
      interestRateAnnualBp: 0,
      status: 'active',
      outstandingPrincipalMinor: 500000,
    },
  ]);
  const tree = await render();
  act(() => tree.root.findByType(SheetTabs).props.onChange('history'));
  const row = tree.root.findAll(
    (n) =>
      n.props.accessibilityRole === 'button' &&
      typeof n.props.onPress === 'function' &&
      !n.props.disabled &&
      n.findAll((c) => c.props.children === 'Active').length > 0
  )[0];
  act(() => row.props.onPress());
  expect(router.push).toHaveBeenCalledWith('/loans?loan=l1');
});

it('closes the sheet after a delete, so the Undo behind it can be seen', async () => {
  (deleteLedgerEntry as jest.Mock).mockResolvedValue({});
  const onClose = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<PersonDetailModal person={person} onClose={onClose} onChanged={jest.fn()} />);
  });
  trees.push(tree);
  act(() => tree.root.findByType(SheetTabs).props.onChange('history'));
  const history = tree.root.findAll((n) => typeof n.props.onDelete === 'function')[0];
  await act(async () => history.props.onDelete(ledger[0]));
  expect(onClose).toHaveBeenCalled();
  expect(mockShowUndo).toHaveBeenCalledWith('Deleted “Dinner”', expect.any(Function));
});

it('asks before closing on an amount that was not recorded', async () => {
  const alert = jest.spyOn(require('@/components/AppDialog'), 'showAlert').mockImplementation(() => {});
  const onClose = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<PersonDetailModal person={person} onClose={onClose} onChanged={jest.fn()} />);
  });
  trees.push(tree);
  const sheet = () => tree.root.findByType(ModalSheet).props;
  act(() => tree.root.findByProps({ testID: 'amount' }).props.onChangeText('500'));
  act(() => sheet().onClose());
  expect(onClose).not.toHaveBeenCalled();
  expect(alert).toHaveBeenCalledTimes(1);
  act(() => tree.root.findByProps({ testID: 'amount' }).props.onChangeText(''));
  act(() => sheet().onClose());
  expect(onClose).toHaveBeenCalledTimes(1);
  alert.mockRestore();
});

it('settles the paise too, so nothing is left owed that the screen rounds away', async () => {
  const open = [{ ...ledger[0], amountMinor: -10040 }];
  (getPersonLedger as jest.Mock).mockResolvedValue(open);
  const tree = await render();
  const chip = tree.root.findAllByType(Chip).find((n) => /^Settle/.test(n.props.label))!;
  expect(chip.props.label).toContain('100.40');
  act(() => chip.props.onPress());
  await act(async () => button(tree, 'I paid them back').props.onPress());
  expect(addLedgerEntry).toHaveBeenCalledWith(expect.objectContaining({ amountMinor: 10040 }));
});

it('words the buttons by a leftover of paise the balance shows as nothing', async () => {
  (getPersonLedger as jest.Mock).mockResolvedValue([{ ...ledger[0], amountMinor: -40 }]);
  const tree = await render();
  expect(tree.root.findByProps({ testID: 'balance' }).props.kicker).toBe('All square');
  expect(button(tree, 'I paid them back')).toBeDefined();
});

it('says which way an entry went, whatever its note', async () => {
  const tree = await render();
  act(() => tree.root.findByType(SheetTabs).props.onChange('history'));
  const row = tree.root.findAll((n) => n.props.accessibilityHint === 'Opens entry actions')[0];
  expect(row.props.accessibilityLabel).toMatch(/^Dinner, \+₹1,200, /);
});

it('edits an entry from the history, closes, and offers Undo even when the list behind can’t refresh', async () => {
  const before = [{ table: 'person_ledger_entries', row: { id: 'entry' } }];
  (updateLedgerEntry as jest.Mock).mockResolvedValue(before);
  const onClose = jest.fn();
  const onChanged = jest.fn().mockRejectedValueOnce(new Error('busy'));
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<PersonDetailModal person={person} onClose={onClose} onChanged={onChanged} />);
  });
  trees.push(tree);
  act(() => tree.root.findByType(SheetTabs).props.onChange('history'));
  const history = tree.root.findAll((n) => typeof n.props.onEdit === 'function')[0];
  act(() => history.props.onEdit(ledger[0]));
  const sheet = tree.root.findByType(EditLedgerEntrySheet);
  act(() => sheet.findByProps({ testID: 'amount' }).props.onChangeText('1300'));
  await act(async () => sheet.findByType(PrimaryButton).props.onPress());
  expect(updateLedgerEntry).toHaveBeenCalledWith('entry', {
    amountMinor: 130_000,
    date: '2026-10-09',
    note: 'Dinner',
  });
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(mockShowUndo).toHaveBeenCalledWith('Entry updated', expect.any(Function));
  await act(async () => mockShowUndo.mock.calls[0][1]());
  expect(undoLedgerEntryEdit).toHaveBeenCalledWith(before);
  expect(onChanged).toHaveBeenCalledTimes(2);
});
