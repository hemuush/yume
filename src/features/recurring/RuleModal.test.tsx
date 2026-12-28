/**
 * The recurring sheet: its card previews the rule as it will be logged, a new rule opens on the category
 * grid, Schedule shows the next three dates, and Delete is a quiet link that still deletes with an undo.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) => (
    <>
      {children}
      {footer}
    </>
  ),
  SheetLink: ({ label, onPress }: { label: string; onPress: () => void }) => {
    const { Pressable, Text: RNText } = require('react-native');
    return (
      <Pressable onPress={onPress}>
        <RNText>{label}</RNText>
      </Pressable>
    );
  },
}));
jest.mock('@/components/DateField', () => ({ DateField: () => null }));
jest.mock('@/components/ToggleSwitch', () => ({ ToggleSwitch: () => null }));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: '#A6B4F2', secondary: '#8FE8C8' }),
}));
const mockShowUndo = jest.fn();
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: mockShowUndo }) }));
jest.mock('@/db/recurring', () => ({
  ...jest.requireActual('@/db/recurring'),
  createRecurringRule: jest.fn(async () => {}),
  runDueRecurringRules: jest.fn(async () => 0),
  deleteRecurringRule: jest.fn(async () => ({ snapshot: true })),
  updateRecurringRule: jest.fn(async () => {}),
  setRecurringRuleActive: jest.fn(async () => {}),
}));

import { RuleModal } from './RuleModal';
import {
  createRecurringRule,
  deleteRecurringRule,
  runDueRecurringRules,
  updateRecurringRule,
} from '@/db/recurring';
import { weekdayDayMonth } from '@/lib/dateLabels';
import { PrimaryButton } from '@/components/PrimaryButton';
import { AmountField } from '@/components/AmountField';

const accounts = [{ id: 'sbi', name: 'SBI', type: 'bank' } as any];
const categories = [
  {
    id: 'subs',
    name: 'YouTube Premium',
    kind: 'expense',
    icon: 'youtube',
    color: '#F27E8C',
    parentId: null,
  } as any,
];
const rule = {
  id: 'r1',
  type: 'expense',
  accountId: 'sbi',
  toAccountId: null,
  categoryId: 'subs',
  amountMinor: 29900,
  note: '',
  frequency: 'monthly',
  intervalCount: 1,
  nextRunDate: '2026-10-01',
  endDate: null,
  active: true,
} as any;

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

async function render(editing: typeof rule | null, available = accounts) {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <RuleModal
        visible
        editing={editing}
        accounts={available}
        categories={categories}
        onClose={jest.fn()}
        onSaved={jest.fn()}
        onDeleted={jest.fn()}
      />
    );
  });
  return tree;
}

describe('recurring sheet', () => {
  it('includes the end date but never previews a run after it', async () => {
    const tree = await render({ ...rule, endDate: '2026-11-01' });
    act(() =>
      tree.root.find((n) => n.props.value === 'setup' && n.props.onChange).props.onChange('schedule')
    );
    const t = texts(tree);
    const i = t.indexOf('Coming up');
    expect(t.slice(i + 1, i + 5)).toEqual(['01', 'OCT', '01', 'NOV']);
    expect(t.slice(i + 1)).not.toContain('DEC');
    act(() => tree.unmount());
  });
  it('leaves out Coming up when the end is before the start', async () => {
    const tree = await render({ ...rule, endDate: '2026-09-01' });
    act(() =>
      tree.root.find((n) => n.props.value === 'setup' && n.props.onChange).props.onChange('schedule')
    );
    expect(texts(tree)).toContain('Repeats');
    expect(texts(tree)).not.toContain('Coming up');
    act(() => tree.unmount());
  });

  it('keeps rule context compact and the amount editable', async () => {
    // This year, so the date is shown without one.
    const nextRunDate = `${new Date().getFullYear()}-10-01`;
    const tree = await render({ ...rule, nextRunDate });
    expect(texts(tree)).toContain('YouTube Premium');
    expect(tree.root.findByType(AmountField).props.value).toBe('299');
    expect(texts(tree)).toContain(
      `Every month · next\u00A0${weekdayDayMonth(nextRunDate).replace(/ /g, '\u00A0')}`
    );
    expect(texts(tree)).not.toContain('each time');
  });

  it('filters long account lists without offering the source as its own transfer destination', async () => {
    const available = [
      ...accounts,
      ...Array.from({ length: 10 }, (_, i) => ({ id: `bank-${i}`, name: `Bank ${i}`, type: 'bank' })),
    ];
    const tree = await render({ ...rule, type: 'transfer', toAccountId: 'bank-1' }, available);
    const destination = tree.root.find(
      (node) => node.props.label === 'To' && typeof node.props.onPress === 'function'
    );
    act(() => destination.props.onPress());
    const search = tree.root.findAll(
      (node) => node.props.label === 'Find an account' && typeof node.props.onChangeText === 'function'
    )[0];
    act(() => search.props.onChangeText('sbi'));
    expect(texts(tree)).toContain('No matching accounts');
    act(() => search.props.onChangeText(' BANK 9 '));
    const match = tree.root.find(
      (node) => node.props.label === 'Bank 9' && typeof node.props.onPress === 'function'
    );
    expect(texts(tree)).not.toContain('Bank 8');
    act(() => match.props.onPress());
    expect(destination.props.value).toBe('Bank 9');
  });

  it('opens a new rule on the category grid', async () => {
    const tree = await render(null);
    const picker = tree.root.find((n) => Array.isArray(n.props.categories) && n.props.onSelect);
    expect(picker.props).toMatchObject({ searchable: true });
  });

  it('shows the next three dates on the Schedule page', async () => {
    const tree = await render(rule);
    act(() =>
      tree.root.find((n) => n.props.value === 'setup' && n.props.onChange).props.onChange('schedule')
    );
    const t = texts(tree);
    const i = t.indexOf('Coming up');
    expect(t.slice(i + 1, i + 7)).toEqual(['01', 'OCT', '01', 'NOV', '01', 'DEC']);
  });

  it('deletes from the quiet link, with an undo', async () => {
    const tree = await render(rule);
    expect(texts(tree)).not.toContain('Delete scheduled entry');
    const more = tree.root.findAll(
      (n) => n.props.accessibilityLabel === 'More options' && typeof n.props.onPress === 'function'
    )[0];
    act(() => more.props.onPress());
    const link = tree.root.find(
      (n) =>
        typeof n.props.onPress === 'function' &&
        n.findAllByType(Text).some((c) => c.props.children === 'Delete scheduled entry')
    );
    const ask = jest.spyOn(require('@/components/AppDialog'), 'showAlert').mockImplementation(() => {});
    await act(async () => {
      await link.props.onPress();
    });
    // It asks first: nothing is deleted until Delete is pressed on the question.
    const buttons = ask.mock.calls[0]![2] as { text: string; onPress?: () => void }[];
    expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Delete']);
    await act(async () => {
      await buttons[1]!.onPress!();
    });
    ask.mockRestore();
    expect(deleteRecurringRule).toHaveBeenCalledWith('r1');
    expect(mockShowUndo).toHaveBeenCalledWith('Deleted scheduled entry', expect.any(Function));
  });

  const amountField = (tree: ReactTestRenderer) =>
    tree.root.findAll((n) => n.props.label === 'Amount' && typeof n.props.onChangeText === 'function')[0];
  const save = async (tree: ReactTestRenderer) => {
    await act(async () => {
      await tree.root
        .findAllByType(PrimaryButton)
        .find((n) => /^(Save|Add)/.test(n.props.title))!
        .props.onPress();
    });
  };

  it('keeps what was typed when the accounts list reloads while it is open', async () => {
    const tree = await render(null);
    await act(async () => amountField(tree).props.onChangeText('450'));
    await act(async () => {
      tree.update(
        <RuleModal
          visible
          editing={null}
          accounts={[...accounts]}
          categories={categories}
          onClose={jest.fn()}
          onSaved={jest.fn()}
          onDeleted={jest.fn()}
        />
      );
    });
    expect(amountField(tree).props.value).toBe('450');
  });

  it('rejects an interval beyond the cap for its frequency, and saves one inside it', async () => {
    const tree = await render(rule);
    act(() =>
      tree.root.find((n) => n.props.value === 'setup' && n.props.onChange).props.onChange('schedule')
    );
    const interval = () =>
      tree.root.findAll(
        (n) =>
          typeof n.props.label === 'string' &&
          n.props.label.startsWith('Every how many') &&
          n.props.onChangeText
      )[0];
    await act(async () => interval().props.onChangeText('9999'));
    await save(tree);
    expect(updateRecurringRule).not.toHaveBeenCalled();
    expect(texts(tree)).toContain('Repeat interval must be between 1 and 120');
    await act(async () => interval().props.onChangeText('3'));
    await save(tree);
    expect(updateRecurringRule).toHaveBeenCalledWith('r1', expect.objectContaining({ intervalCount: 3 }));
  });
});

it.each([true, false])('confirms a status change from active=%s before writing', async (active) => {
  const dialog = require('@/components/AppDialog');
  const alert = jest.spyOn(dialog, 'showAlert').mockImplementation(() => {});
  const { setRecurringRuleActive } = require('@/db/recurring');
  setRecurringRuleActive.mockClear();
  const tree = await render({ ...rule, active });
  const disclosure = tree.root.find((n) => n.props.title === 'More options' && typeof n.type !== 'string');
  // Disclosure content mounts only when expanded.
  const button = disclosure.findAll((n) => n.props.accessibilityRole === 'button' && n.props.onPress)[0];
  if (button) act(() => button.props.onPress());
  const label = active ? 'Pause scheduled entry' : 'Resume scheduled entry';
  act(() => tree.root.find((n) => n.props.label === label && n.props.onPress).props.onPress());
  expect(setRecurringRuleActive).not.toHaveBeenCalled();
  const args = alert.mock.calls.at(-1) as any[];
  expect(args[1]).toContain('haven’t saved');
  await act(async () => {
    await args[2][1].onPress();
  });
  expect(setRecurringRuleActive).toHaveBeenCalledWith('r1', !active);
  alert.mockRestore();
});

it('warns before changing an overdue confirm-first rule to automatic posting', async () => {
  const dialog = require('@/components/AppDialog');
  const alert = jest.spyOn(dialog, 'showAlert').mockImplementation(() => {});
  (updateRecurringRule as jest.Mock).mockClear();
  const tree = await render({ ...rule, postingMode: 'confirm', nextRunDate: '2020-01-01' });
  act(() => tree.root.find((n) => n.props.value === 'setup' && n.props.onChange).props.onChange('schedule'));
  act(() =>
    tree.root.find((n) => n.props.value === 'confirm' && n.props.onChange).props.onChange('automatic')
  );
  await act(async () =>
    tree.root
      .findAllByType(PrimaryButton)
      .find((n) => /^(Save|Add)/.test(n.props.title))!
      .props.onPress()
  );
  expect(updateRecurringRule).not.toHaveBeenCalled();
  expect(alert.mock.calls.at(-1)?.[0]).toMatch(/^Log \d+ past entries\?$/);
  const buttons = alert.mock.calls.at(-1)?.[2] as { onPress?: () => Promise<void> }[];
  await act(async () => {
    await buttons[1].onPress!();
  });
  expect(updateRecurringRule).toHaveBeenCalledWith(
    'r1',
    expect.objectContaining({ postingMode: 'automatic' })
  );
  alert.mockRestore();
});

it('serializes confirmed recurring saves with save, delete and pause actions', async () => {
  const alert = jest.spyOn(require('@/components/AppDialog'), 'showAlert').mockImplementation(() => {});
  let resolve!: () => void;
  (updateRecurringRule as jest.Mock)
    .mockClear()
    .mockImplementationOnce(() => new Promise<void>((r) => (resolve = r)));
  const tree = await render({ ...rule, postingMode: 'confirm', nextRunDate: '2020-01-01' });
  const { setRecurringRuleActive } = require('@/db/recurring');
  (deleteRecurringRule as jest.Mock).mockClear();
  setRecurringRuleActive.mockClear();
  const disclosure = tree.root.find((n) => n.props.title === 'More options' && typeof n.type !== 'string');
  act(() =>
    disclosure.findAll((n) => n.props.accessibilityRole === 'button' && n.props.onPress)[0].props.onPress()
  );
  const remove = tree.root.find((n) => n.props.label === 'Delete scheduled entry' && n.props.onPress).props
    .onPress;
  act(() =>
    tree.root.find((n) => n.props.label === 'Pause scheduled entry' && n.props.onPress).props.onPress()
  );
  const pause = (alert.mock.calls.at(-1)?.[2] as { onPress: () => void }[])[1].onPress;
  act(() => tree.root.find((n) => n.props.value === 'setup' && n.props.onChange).props.onChange('schedule'));
  act(() =>
    tree.root.find((n) => n.props.value === 'confirm' && n.props.onChange).props.onChange('automatic')
  );
  const press = tree.root.findAllByType(PrimaryButton).find((n) => /^Save/.test(n.props.title))!.props
    .onPress;
  await act(async () => press());
  const confirm = (alert.mock.calls.at(-1)?.[2] as { onPress: () => void }[])[1].onPress;
  await act(async () => {
    confirm();
    confirm();
    pause();
    await remove();
    await press();
  });
  // Even an old main-button callback and an old confirmation cannot overlap writes.
  expect(updateRecurringRule).toHaveBeenCalledTimes(1);
  expect(deleteRecurringRule).not.toHaveBeenCalled();
  expect(setRecurringRuleActive).not.toHaveBeenCalled();
  await act(async () => resolve());
  act(() => tree.unmount());
  alert.mockRestore();
});

it('opens one-off controls from Schedule and returns without losing the recurring draft', async () => {
  const { NextOccurrenceSheet } = require('./NextOccurrenceSheet');
  const { ModalSheet } = require('@/components/ModalSheet');
  const tree = await render(rule);
  act(() => tree.root.findByType(AmountField).props.onChangeText('450'));
  expect(tree.root.findAllByType(NextOccurrenceSheet)).toHaveLength(0);
  act(() => tree.root.find((n) => n.props.value === 'setup' && n.props.onChange).props.onChange('schedule'));
  const action = tree.root.findAll(
    (n) => n.props.label === 'Next one only' && typeof n.props.onPress === 'function'
  )[0];
  act(() => action.props.onPress());
  expect(tree.root.findByType(NextOccurrenceSheet).props.rule.id).toBe(rule.id);
  expect(tree.root.findAllByType(ModalSheet).map((n) => n.props.visible)).toEqual([false, true]);
  act(() => tree.root.findByType(NextOccurrenceSheet).props.onClose());
  expect(tree.root.findAllByType(NextOccurrenceSheet)).toHaveLength(0);
  act(() => tree.root.find((n) => n.props.value === 'schedule' && n.props.onChange).props.onChange('setup'));
  expect(tree.root.findByType(AmountField).props.value).toBe('450');
  act(() => tree.unmount());
});

it('keeps the prefilled day of the month when the first run is clamped to a shorter month', async () => {
  let tree!: ReactTestRenderer;
  const prefill = {
    type: 'expense' as const,
    accountId: 'sbi',
    toAccountId: null,
    categoryId: 'subs',
    amountMinor: 29900,
    note: '',
    nextRunDate: '2099-02-28',
    anchorDay: 31,
  };
  await act(async () => {
    tree = create(
      <RuleModal
        visible
        editing={null}
        accounts={accounts}
        categories={categories}
        prefill={prefill}
        onClose={jest.fn()}
        onSaved={jest.fn()}
        onDeleted={jest.fn()}
      />
    );
  });
  await act(async () => tree.root.findByType(PrimaryButton).props.onPress());
  expect(createRecurringRule).toHaveBeenCalledWith(
    expect.objectContaining({ nextRunDate: '2099-02-28', anchorDay: 31 })
  );
  act(() => tree.unmount());
});

it('does not offer to log past entries for a paused rule', async () => {
  const past = { ...rule, postingMode: 'confirm', nextRunDate: '2020-01-01' };
  const { showAlert } = require('@/components/AppDialog');
  for (const active of [true, false]) {
    jest.mocked(showAlert).mockClear();
    jest.mocked(updateRecurringRule).mockClear();
    const tree = await render({ ...past, active });
    act(() =>
      tree.root.find((n) => n.props.value === 'setup' && n.props.onChange).props.onChange('schedule')
    );
    act(() =>
      tree.root.find((n) => n.props.value === 'confirm' && n.props.onChange).props.onChange('automatic')
    );
    await act(async () => tree.root.findByType(PrimaryButton).props.onPress());
    expect(showAlert).toHaveBeenCalledTimes(active ? 1 : 0);
    expect(updateRecurringRule).toHaveBeenCalledTimes(active ? 0 : 1);
    act(() => tree.unmount());
  }
});

it.each([
  ['2026-01-01', 1],
  ['2999-01-01', 0],
])('records what is already due as soon as a rule starting %s is saved', async (nextRunDate, runs) => {
  jest.mocked(runDueRecurringRules).mockClear();
  const tree = await render({ ...rule, nextRunDate });
  const save = tree.root.findAllByType(PrimaryButton).at(-1)!;
  await act(async () => save.props.onPress());
  expect(runDueRecurringRules).toHaveBeenCalledTimes(runs);
  act(() => tree.unmount());
});

it('starts a scheduled transfer to the only other account, and turns it round when From is that account', async () => {
  const inr = { type: 'bank', currency: 'INR', archived: false };
  const two = [
    { ...inr, id: 'sbi', name: 'SBI' },
    { ...inr, id: 'cash', name: 'Cash' },
  ] as any[];
  jest.mocked(createRecurringRule).mockClear();
  const tree = await render(null, two);
  act(() =>
    tree.root.find((n) => n.props.value === 'expense' && n.props.onChange).props.onChange('transfer')
  );
  act(() => tree.root.findAllByType(AmountField)[0].props.onChangeText('500'));
  act(() => tree.root.find((n) => n.props.label === 'From' && n.props.onPress).props.onPress());
  act(() => tree.root.find((n) => n.props.selectedId === 'sbi' && n.props.onPick).props.onPick('cash'));
  await act(async () => tree.root.findAllByType(PrimaryButton).at(-1)!.props.onPress());
  expect(createRecurringRule).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'transfer', accountId: 'cash', toAccountId: 'sbi' })
  );
  act(() => tree.unmount());
});

it('asks before closing on a change, not on an end date switched on and off again', async () => {
  const tree = await render(rule);
  const close = () =>
    act(() =>
      tree.root.find((n) => n.props.title === 'Edit scheduled entry' && n.props.onClose).props.onClose()
    );
  const toggle = (on: boolean) =>
    act(() => tree.root.find((n) => n.props.accessibilityLabel === 'Ends on a date').props.onChange(on));
  const showAlert = jest.spyOn(require('@/components/AppDialog'), 'showAlert').mockImplementation(() => {});
  showAlert.mockClear();
  act(() => tree.root.find((n) => n.props.value === 'setup' && n.props.onChange).props.onChange('schedule'));
  toggle(true);
  act(() =>
    tree.root.find((n) => n.props.label === 'Ends on' && n.props.onChange).props.onChange('2031-01-01')
  );
  close();
  expect(showAlert).toHaveBeenCalledTimes(1);
  toggle(false);
  close();
  expect(showAlert).toHaveBeenCalledTimes(1);
  showAlert.mockRestore();
  act(() => tree.unmount());
});

it('keeps what was typed when the page behind reads the same entry again', async () => {
  const sheet = (editing: typeof rule) => (
    <RuleModal
      visible
      editing={editing}
      accounts={accounts}
      categories={categories}
      onClose={jest.fn()}
      onSaved={jest.fn()}
      onDeleted={jest.fn()}
    />
  );
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(sheet(rule));
  });
  act(() => tree.root.findByType(AmountField).props.onChangeText('450'));
  await act(async () => tree.update(sheet({ ...rule })));
  expect(tree.root.findByType(AmountField).props.value).toBe('450');
  await act(async () => tree.update(sheet({ ...rule, amountMinor: 50000 })));
  expect(tree.root.findByType(AmountField).props.value).toBe('500');
  act(() => tree.unmount());
});
