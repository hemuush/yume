import { NextOccurrenceSheet } from './NextOccurrenceSheet';
import { SheetFlow } from '@/components/SheetFlow';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import {
  setRecurringRuleActive,
  createRecurringRule,
  updateRecurringRule,
  deleteRecurringRule,
  restoreRecurringRule,
  RecurringRuleInput,
  runDueRecurringRules,
} from '@/db/recurring';
import { useUndoToast } from '@/components/UndoToast';
import { haptics } from '@/lib/haptics';
import { Account, Category, RecurringRule, RecurrenceFrequency, TransactionType } from '@/types';
import { ModalSheet, SheetLink } from '@/components/ModalSheet';
import { InsightDisclosure } from '@/components/InsightCard';
import { DraftCard } from '@/components/DraftCard';
import { SettingsRow } from '@/components/SettingsRow';
import { theme, modalFooterStyles as f } from '@/constants/theme';
import { screenStyles as h } from '@/components/screenStyles';
import { useAccent } from '@/theme/AccentContext';
import { hexToRgba } from '@/lib/color';
import { weekdayDayMonthMaybeYear, dayMonth } from '@/lib/dateLabels';
import { FormInput } from '@/components/FormInput';
import { NOTE_MAX_LENGTH } from '@/lib/textLimits';
import { PrivateAmountField } from '@/components/PrivateAmountField';
import { SheetTabs } from '@/components/SheetTabs';
import { PrimaryButton } from '@/components/PrimaryButton';
import { toMinor } from '@/lib/money';
import { toLocalIsoDate, addMonthsToIsoDate } from '@/lib/date';
import { runsBetween } from '@/lib/recurrence';
import { CategoryPicker } from '@/components/CategoryPicker';
import { styles } from './recurring.styles';
import { cadenceLabel, MAX_INTERVAL, typedInterval } from './recurring.helpers';
import { AccountChoices } from './AccountChoices';
import { RuleSchedule } from './RuleSchedule';
import { errorMessage } from '@/lib/errorMessage';
import { showAlert } from '@/components/AppDialog';
import { useFieldError } from '@/hooks/useFieldError';
import { FieldError } from '@/components/FieldError';
import { FormError } from '@/components/FormError';
import { categorySentence, parentNameOf, joinSub } from '@/lib/categoryLabel';
import { gluePiece } from '@/lib/keepTogether';
import { onlyDestinationOf, savingsAccountIdsOf, spendableAccountsOf } from '@/lib/account';
import { isSavingsEntry } from '@/lib/privateSummary';
import { AnnualBillPreparation } from './AnnualBillPreparation';
import { useConfirmClose } from '@/hooks/useConfirmClose';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useStableValue } from '@/lib/stableData';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { rebuildNotificationsAfterCommit } from '@/db/afterCommit';

const TX_TYPES: { label: string; value: TransactionType }[] = [
  { label: 'Expense', value: 'expense' },
  { label: 'Income', value: 'income' },
  { label: 'Transfer', value: 'transfer' },
];

/** Everything the form holds, as typed and picked. */
interface EnteredRule {
  type: TransactionType;
  accountId: string | null;
  toAccountId: string | null;
  categoryId: string | null;
  amount: string;
  note: string;
  postingMode: 'automatic' | 'confirm';
  frequency: RecurrenceFrequency;
  intervalCount: string;
  startDate: string;
  hasEndDate: boolean;
  endDate: string;
}

/** What a form would save, to tell whether anything changed: an end date counts only while there is one. */
const ruleKey = (rule: EnteredRule) =>
  JSON.stringify({ ...rule, endDate: rule.hasEndDate ? rule.endDate : '' });

/** A scheduled entry's sheet: a new one, or one being edited, paused or deleted. */
export function RuleModal({
  visible,
  editing: editingRead,
  accounts,
  categories,
  onClose,
  onSaved,
  onDeleted,
  prefill: prefillRead,
  backLabel,
}: {
  visible: boolean;
  editing: RecurringRule | null;
  accounts: Account[];
  categories: Category[];
  onClose: () => void;
  /** The saved entry, when the save came from this form itself. */
  onSaved: (saved?: RecurringRule) => void;
  onDeleted: () => void;
  backLabel?: string;
  /** A new rule's starting values — "Make it recurring" on an entry fills the form from it. */
  prefill?: {
    type: TransactionType;
    accountId: string;
    toAccountId: string | null;
    categoryId: string | null;
    amountMinor: number;
    note: string;
    nextRunDate: string;
    /** The real day of the month behind `nextRunDate`: 31 when that date is a clamped 28 Feb. */
    anchorDay?: number;
  };
}) {
  // The page behind may read the same entry again while this is open: only a real change refills the form.
  const editing = useStableValue(editingRead);
  const prefill = useStableValue(prefillRead);
  const { show: showUndo } = useUndoToast();
  const { accent, secondary } = useAccent();
  const [type, setType] = useState<TransactionType>('expense');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [toAccountId, setToAccountId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [postingMode, setPostingMode] = useState<'automatic' | 'confirm'>('automatic');
  const [occurrenceVisible, setOccurrenceVisible] = useState(false);
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [intervalCount, setIntervalCount] = useState('1');
  const [startDate, setStartDate] = useState(() => toLocalIsoDate(new Date()));
  const [hasEndDate, setHasEndDate] = useState(false);
  const [endDate, setEndDate] = useState(() => addMonthsToIsoDate(toLocalIsoDate(new Date()), 12));
  const [saving, setSaving] = useState(false);
  // Confirmation callbacks outlive submitOnce; every write must share this synchronous lock.
  const runMutation = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const [error, setError] = useState<string | null>(null);
  const problem = useFieldError<'amount' | 'account' | 'category' | 'to' | 'end' | 'interval'>(
    error,
    setError
  );
  const [tab, setTab] = useState<'setup' | 'schedule'>('setup');
  // The entered fields as the sheet opened, so closing with something changed asks first.
  const [openedWith, setOpenedWith] = useState('');
  // Which row's picker is open in place — one at a time.
  const [open, setOpen] = useState<'account' | 'to' | 'category' | null>(null);

  // The form resets when the sheet opens (or what it edits changes), not whenever the accounts list reloads
  // underneath it, which would wipe what's been typed; so the effect reads the latest accounts from a ref.
  const accountsRef = useRef(accounts);
  useEffect(() => {
    accountsRef.current = accounts;
  }, [accounts]);

  useEffect(() => {
    if (!visible) return;
    // Taken when it opens, not frozen at mount: the screen stays alive past midnight.
    const today = toLocalIsoDate(new Date());
    setOccurrenceVisible(false);
    const start = editing?.nextRunDate ?? prefill?.nextRunDate ?? today;
    const source = editing ?? prefill;
    const opened: EnteredRule = {
      type: source?.type ?? 'expense',
      accountId: source?.accountId ?? accountsRef.current[0]?.id ?? null,
      toAccountId: source?.toAccountId ?? null,
      categoryId: source?.categoryId ?? null,
      amount: source && source.amountMinor > 0 ? (source.amountMinor / 100).toString() : '',
      note: source?.note ?? '',
      postingMode: editing?.postingMode ?? 'automatic',
      frequency: editing?.frequency ?? 'monthly',
      intervalCount: String(editing?.intervalCount ?? 1),
      startDate: start,
      hasEndDate: !!editing?.endDate,
      endDate: editing?.endDate ?? addMonthsToIsoDate(editing ? start : today, 12),
    };
    setType(opened.type);
    setAccountId(opened.accountId);
    setToAccountId(opened.toAccountId);
    setCategoryId(opened.categoryId);
    setAmount(opened.amount);
    setNote(opened.note);
    setPostingMode(opened.postingMode);
    setFrequency(opened.frequency);
    setIntervalCount(opened.intervalCount);
    setStartDate(opened.startDate);
    setHasEndDate(opened.hasEndDate);
    setEndDate(opened.endDate);
    setOpenedWith(ruleKey(opened));
    setError(null);
    setTab('setup');
    // A new rule opens on the category grid; an existing one on its summary.
    setOpen(editing || prefill?.categoryId || prefill?.type === 'transfer' ? null : 'category');
  }, [visible, editing, prefill]);

  const filteredCategories = useMemo(() => {
    const parentId = categories.find((c) => c.id === categoryId)?.parentId;
    return categories.filter(
      (c) =>
        c.kind === (type === 'income' ? 'income' : 'expense') &&
        (!c.archived || c.id === categoryId || c.id === parentId)
    );
  }, [categories, type, categoryId]);
  // Same rule as the add-transaction screen: a recurring expense/income can't fire straight out of a savings
  // account (transfer out first); validate() in src/db/recurring.ts enforces it too.
  // An archived account is offered only to the entry that already uses it.
  const offeredAccounts = useMemo(
    () => accounts.filter((a) => !a.archived || a.id === editing?.accountId || a.id === editing?.toAccountId),
    [accounts, editing]
  );
  const spendableAccounts = useMemo(() => spendableAccountsOf(offeredAccounts), [offeredAccounts]);
  const pickableAccounts = type === 'transfer' ? offeredAccounts : spendableAccounts;
  const effectiveAccountId =
    accountId && pickableAccounts.some((a) => a.id === accountId)
      ? accountId
      : // Never the account a transfer already goes to (a SIP opens with only that one known).
        ((pickableAccounts.find((a) => type !== 'transfer' || a.id !== toAccountId) ?? pickableAccounts[0])
          ?.id ?? null);
  // With one other account to move money to, the transfer goes there until another is picked.
  const effectiveToAccountId =
    toAccountId ?? (type === 'transfer' ? onlyDestinationOf(offeredAccounts, effectiveAccountId) : null);

  const entered: EnteredRule = {
    type,
    accountId,
    toAccountId,
    categoryId,
    amount,
    note,
    postingMode,
    frequency,
    intervalCount,
    startDate,
    hasEndDate,
    endDate,
  };
  const askThenClose = useConfirmClose(() => ruleKey(entered) !== openedWith, onClose);

  const onTypeChange = (next: TransactionType) => {
    setType(next);
    setCategoryId(null);
    setOpen(
      next !== 'transfer'
        ? 'category'
        : toAccountId || onlyDestinationOf(offeredAccounts, effectiveAccountId)
          ? null
          : 'to'
    );
  };

  // A new rule keeps its prefilled day of the month until its start date is changed.
  const newAnchor = !editing && startDate === prefill?.nextRunDate ? prefill.anchorDay : undefined;

  // The field may be on the other tab, where nothing would show: go there.
  const wrong = (field: Parameters<typeof problem.fail>[0], message: string) => {
    setTab(field === 'end' || field === 'interval' ? 'schedule' : 'setup');
    problem.fail(field, message);
  };

  const submit = async () => {
    setError(null);
    const amountMinor = toMinor(Number(amount || '0'));
    if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
      wrong('amount', 'Enter a valid amount');
      return;
    }
    if (!effectiveAccountId) {
      wrong('account', 'Add an account first');
      return;
    }
    if (type !== 'transfer' && !categoryId) {
      wrong('category', 'Pick a category');
      return;
    }
    if (type === 'transfer' && (!effectiveToAccountId || effectiveToAccountId === effectiveAccountId)) {
      wrong('to', 'Pick the account it goes to');
      return;
    }
    if (hasEndDate && endDate < startDate) {
      wrong('end', 'The end date is before the start date');
      return;
    }
    const interval = parseInt(intervalCount || '0', 10);
    if (!Number.isInteger(interval) || interval <= 0 || interval > MAX_INTERVAL[frequency]) {
      wrong('interval', `Repeat interval must be between 1 and ${MAX_INTERVAL[frequency]}`);
      return;
    }

    const input: RecurringRuleInput = {
      type,
      accountId: effectiveAccountId,
      toAccountId: type === 'transfer' ? effectiveToAccountId : null,
      categoryId: type === 'transfer' ? null : categoryId,
      amountMinor,
      note,
      frequency,
      intervalCount: interval,
      nextRunDate: startDate,
      postingMode,
      paymentMode: editing?.paymentMode ?? null,
      endDate: hasEndDate ? endDate : null,
      ...(newAnchor ? { anchorDay: newAnchor } : {}),
    };

    // A start in the past posts every missed run the next time the app opens: say how many first. A paused entry posts
    // nothing, and resuming it skips what was missed.
    const today = toLocalIsoDate(new Date());
    if (
      (!editing || editing.active) &&
      postingMode === 'automatic' &&
      startDate < today &&
      (startDate !== editing?.nextRunDate || editing?.postingMode === 'confirm')
    ) {
      const past = runsBetween(
        {
          nextRunDate: startDate,
          frequency,
          intervalCount: interval,
          anchorDay: newAnchor ?? Number(startDate.slice(8, 10)),
          endDate: input.endDate ?? null,
        },
        '',
        today
      );
      if (past > 0) {
        showAlert(
          `Log ${past} past ${past === 1 ? 'entry' : 'entries'}?`,
          `Starting on ${dayMonth(startDate)} adds every run from then up to today.`,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: past === 1 ? 'Log it' : `Log ${past}`, onPress: () => void save(input) },
          ]
        );
        return;
      }
    }
    await save(input);
  };

  const save = (input: RecurringRuleInput) =>
    runMutation(async () => {
      setSaving(true);
      try {
        const saved = editing
          ? await updateRecurringRule(editing.id, input)
          : await createRecurringRule(input);
        await postRunsAlreadyDue(input);
        onSaved(saved);
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setSaving(false);
      }
    });
  const submitOnce = useSaveOnce(submit);

  // A run due today or earlier is recorded now, not the next time the app opens. The entry is already saved, so a
  // failure here must not read as a failed save (a retry would add it twice); the next app open tries again.
  const postRunsAlreadyDue = async (input: RecurringRuleInput) => {
    if (input.postingMode !== 'automatic' || input.nextRunDate > toLocalIsoDate(new Date())) return;
    try {
      if ((await runDueRecurringRules()) > 0) {
        emitTransactionsChanged();
        await rebuildNotificationsAfterCommit();
      }
    } catch (e) {
      console.error('Recurring catch-up failed:', e);
    }
  };

  const deleteNow = () =>
    runMutation(async () => {
      if (!editing) return;
      setSaving(true);
      try {
        const snapshot = await deleteRecurringRule(editing.id);
        haptics.warn();
        onDeleted();
        showUndo('Deleted scheduled entry', async () => {
          await restoreRecurringRule(snapshot);
          onDeleted();
        });
      } catch (e) {
        showAlert('Couldn’t delete', errorMessage(e));
      } finally {
        setSaving(false);
      }
    });

  const confirmDelete = () => {
    if (!editing || saving) return;
    showAlert(
      'Delete this scheduled entry?',
      'It stops posting. Entries it already recorded stay. You can undo this right after.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void deleteNow() },
      ]
    );
  };

  const toggleActive = () =>
    runMutation(async () => {
      if (!editing || saving) return;
      setSaving(true);
      try {
        await setRecurringRuleActive(editing.id, !editing.active);
        onSaved();
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setSaving(false);
      }
    });
  const confirmActive = () => {
    if (!editing || saving) return;
    showAlert(
      editing.active ? 'Pause this scheduled entry?' : 'Resume this scheduled entry?',
      'Changes you haven’t saved here will be lost.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: editing.active ? 'Pause' : 'Resume', onPress: () => void toggleActive() },
      ]
    );
  };

  // A live card of the entry as it will be logged, then two pages: what gets logged, and when.
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const cat = categoriesById.get(categoryId ?? '');
  // Judged on what the form opened with: picking another category must not uncover the saved amount.
  const source = editing ?? prefill;
  const sensitiveSource = !!source && isSavingsEntry(source, categoriesById, savingsAccountIdsOf(accounts));
  const accountName = (id: string | null) => accounts.find((a) => a.id === id)?.name;
  const toggle = (which: 'account' | 'to' | 'category') => setOpen((o) => (o === which ? null : which));

  return (
    <SheetFlow visible={visible}>
      <ModalSheet
        flowPage
        backLabel={backLabel}
        dismissible={!saving}
        visible={visible && !occurrenceVisible}
        title={editing ? 'Edit scheduled entry' : 'New scheduled entry'}
        onClose={askThenClose}
        footer={
          <View style={f.footerCol}>
            <FormError message={problem.rest} />
            <PrimaryButton
              title={saving ? 'Saving…' : editing ? 'Save changes' : 'Create entry'}
              onPress={submitOnce}
              loading={saving}
              disabled={saving}
            />
          </View>
        }
      >
        <DraftCard
          hue={type === 'transfer' ? secondary : (cat?.color ?? accent)}
          icon={type === 'transfer' ? 'swap-horizontal' : (cat?.icon ?? 'repeat')}
          kicker={joinSub([
            cadenceLabel(frequency, typedInterval(intervalCount, frequency)),
            gluePiece(`next ${weekdayDayMonthMaybeYear(startDate)}`),
          ])}
          title={
            note ||
            (type === 'transfer'
              ? `${accountName(effectiveAccountId) ?? '—'} → ${accountName(effectiveToAccountId) ?? '…'}`
              : cat
                ? categorySentence(cat.name, parentNameOf(cat.id, categoriesById))
                : editing
                  ? 'Scheduled entry'
                  : 'New scheduled entry')
          }
        />
        {editing && editing.type === 'expense' && editing.frequency === 'yearly' && (
          <AnnualBillPreparation
            rule={editing}
            accounts={accounts}
            onNavigate={askThenClose}
            sensitive={sensitiveSource}
          />
        )}
        <SheetTabs
          options={[
            { label: 'Set up', value: 'setup' },
            { label: 'Schedule', value: 'schedule' },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'setup' ? (
          <>
            {!editing && <SheetTabs options={TX_TYPES} value={type} onChange={onTypeChange} />}
            <PrivateAmountField
              key={editing?.id ?? 'new'}
              sensitive={sensitiveSource}
              label="Amount"
              error={problem.at('amount')}
              value={amount}
              onChangeText={setAmount}
              placeholder="0.00"
            />
            <View style={[h.card, h.cardInSheet]}>
              <SettingsRow
                compact
                round
                icon="bank"
                label={type === 'transfer' ? 'From' : 'Account'}
                value={accountName(effectiveAccountId)}
                onPress={() => toggle('account')}
                expanded={open === 'account'}
              />
              {open === 'account' && (
                <AccountChoices
                  accounts={pickableAccounts}
                  selectedId={effectiveAccountId}
                  onPick={(id) => {
                    // Moving it out of the account it was going to turns the transfer round.
                    if (type === 'transfer' && id === effectiveToAccountId)
                      setToAccountId(effectiveAccountId);
                    setAccountId(id);
                    setOpen(null);
                  }}
                />
              )}
              {type === 'transfer' ? (
                <>
                  <SettingsRow
                    compact
                    round
                    icon="swap-horizontal"
                    label="To"
                    value={accountName(effectiveToAccountId) ?? 'Pick one'}
                    onPress={() => toggle('to')}
                    expanded={open === 'to'}
                    divider
                  />
                  {open === 'to' && (
                    <AccountChoices
                      accounts={offeredAccounts.filter((a) => a.id !== effectiveAccountId)}
                      selectedId={effectiveToAccountId}
                      onPick={(id) => {
                        setToAccountId(id);
                        setOpen(null);
                      }}
                    />
                  )}
                </>
              ) : (
                <>
                  <SettingsRow
                    compact
                    round
                    icon={cat?.icon ?? 'shape-outline'}
                    iconBg={cat ? hexToRgba(cat.color, 0.25) : theme.colors.surfaceAlt}
                    label="Category"
                    value={
                      cat ? categorySentence(cat.name, parentNameOf(cat.id, categoriesById)) : 'Pick one'
                    }
                    onPress={() => toggle('category')}
                    expanded={open === 'category'}
                    divider
                  />
                  {open === 'category' && (
                    <View style={styles.rowPanelGrid}>
                      <CategoryPicker
                        categories={filteredCategories}
                        selectedId={categoryId}
                        onSelect={(id) => {
                          setCategoryId(id);
                          setOpen(null);
                        }}
                        searchable
                      />
                    </View>
                  )}
                </>
              )}
            </View>
            <FieldError message={problem.at('account') ?? problem.at('to') ?? problem.at('category')} />
            <FormInput
              label={type === 'expense' ? 'Label (optional)' : 'Note (optional)'}
              value={note}
              onChangeText={setNote}
              maxLength={NOTE_MAX_LENGTH}
              placeholder="e.g. Netflix"
            />
            {editing && (
              <InsightDisclosure title="More options">
                <Text style={styles.fieldLabel}>Entry type</Text>
                <SheetTabs options={TX_TYPES} value={type} onChange={onTypeChange} />
                <SheetLink
                  danger={false}
                  label={editing.active ? 'Pause scheduled entry' : 'Resume scheduled entry'}
                  onPress={confirmActive}
                  disabled={saving}
                />
                <SheetLink label="Delete scheduled entry" onPress={confirmDelete} disabled={saving} />
              </InsightDisclosure>
            )}
          </>
        ) : (
          <RuleSchedule
            editing={editing}
            postingMode={postingMode}
            onPostingMode={setPostingMode}
            frequency={frequency}
            onFrequency={setFrequency}
            interval={intervalCount}
            onInterval={setIntervalCount}
            startDate={startDate}
            onStartDate={setStartDate}
            endDate={hasEndDate ? endDate : null}
            suggestedEndDate={endDate}
            onEnds={setHasEndDate}
            onEndDate={setEndDate}
            anchorDay={newAnchor}
            intervalError={problem.at('interval')}
            endError={problem.at('end')}
            onNextOccurrence={() => {
              if (!saving) setOccurrenceVisible(true);
            }}
          />
        )}
      </ModalSheet>
      {visible && occurrenceVisible && editing && (
        <NextOccurrenceSheet
          rule={editing}
          sensitive={sensitiveSource}
          onClose={() => setOccurrenceVisible(false)}
          onSaved={() => {
            setOccurrenceVisible(false);
            onSaved();
            onClose();
          }}
        />
      )}
    </SheetFlow>
  );
}
