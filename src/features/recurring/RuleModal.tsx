import { NextOccurrenceSheet } from './NextOccurrenceSheet';
import { SheetFlow } from '@/components/SheetFlow';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { Text } from '@/components/Text';
import {
  advanceDate,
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
import { hexToRgba, shade } from '@/lib/color';
import { weekdayDayMonth, dayMonth } from '@/lib/dateLabels';
import { DateTile } from '@/components/DateTile';
import { FormInput } from '@/components/FormInput';
import { NOTE_MAX_LENGTH } from '@/lib/textLimits';
import { SearchBox } from '@/components/SearchBox';
import { AmountField } from '@/components/AmountField';
import { PrivateAmountField } from '@/components/PrivateAmountField';
import { SheetTabs } from '@/components/SheetTabs';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Chip } from '@/components/Chip';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { toMinor } from '@/lib/money';
import { toLocalIsoDate, addMonthsToIsoDate } from '@/lib/date';
import { runsBetween } from '@/lib/recurrence';
import { DateField } from '@/components/DateField';
import { CategoryPicker } from '@/components/CategoryPicker';
import { styles } from './recurring.styles';
import { cadenceLabel, frequencyNoun } from './recurring.helpers';
import { errorMessage } from '@/lib/errorMessage';
import { showAlert } from '@/components/AppDialog';
import { categorySentence, parentNameOf, joinSub } from '@/lib/categoryLabel';
import { gluePiece } from '@/lib/keepTogether';
import { savingsAccountIdsOf, spendableAccountsOf } from '@/lib/account';
import { isSavingsEntry } from '@/lib/privateSummary';
import { AnnualBillPreparation } from './AnnualBillPreparation';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { rebuildNotificationsAfterCommit } from '@/db/afterCommit';

const TX_TYPES: { label: string; value: TransactionType }[] = [
  { label: 'Expense', value: 'expense' },
  { label: 'Income', value: 'income' },
  { label: 'Transfer', value: 'transfer' },
];

const FREQUENCIES: { label: string; value: RecurrenceFrequency }[] = [
  { label: 'Daily', value: 'daily' },
  { label: 'Weekly', value: 'weekly' },
  { label: 'Monthly', value: 'monthly' },
  { label: 'Yearly', value: 'yearly' },
];

/** The most "every N …" a rule may skip: far enough for any real bill, short of dates in the next century. */
const MAX_INTERVAL: Record<RecurrenceFrequency, number> = {
  daily: 365,
  weekly: 104,
  monthly: 120,
  yearly: 10,
};

function AccountChoices({
  accounts,
  selectedId,
  onPick,
}: {
  accounts: Account[];
  selectedId: string | null;
  onPick: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const searchable = accounts.length > 8;
  const term = searchable ? query.trim().toLocaleLowerCase() : '';
  const matches = term
    ? accounts.filter((account) => account.name.toLocaleLowerCase().includes(term))
    : accounts;
  return (
    <View style={styles.rowPanelGrid}>
      {searchable && (
        <SearchBox
          label="Find an account"
          placeholder="Find an account"
          value={query}
          onChangeText={setQuery}
        />
      )}
      {matches.length === 0 ? (
        <Text style={styles.hint}>{term ? 'No matching accounts' : 'No eligible accounts'}</Text>
      ) : (
        <View style={styles.rowPanel}>
          {matches.map((account) => (
            <Chip
              key={account.id}
              label={account.name}
              active={selectedId === account.id}
              onPress={() => {
                Keyboard.dismiss();
                onPick(account.id);
              }}
            />
          ))}
        </View>
      )}
    </View>
  );
}

export function RuleModal({
  visible,
  editing,
  accounts,
  categories,
  onClose,
  onSaved,
  onDeleted,
  prefill,
  backLabel,
}: {
  visible: boolean;
  editing: RecurringRule | null;
  accounts: Account[];
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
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
  const [tab, setTab] = useState<'setup' | 'schedule'>('setup');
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
    setPostingMode(editing?.postingMode ?? 'automatic');
    if (editing) {
      setType(editing.type);
      setAccountId(editing.accountId);
      setToAccountId(editing.toAccountId);
      setCategoryId(editing.categoryId);
      setAmount((editing.amountMinor / 100).toString());
      setNote(editing.note);
      setFrequency(editing.frequency);
      setIntervalCount(String(editing.intervalCount));
      setStartDate(editing.nextRunDate);
      setHasEndDate(!!editing.endDate);
      setEndDate(editing.endDate ?? addMonthsToIsoDate(editing.nextRunDate, 12));
    } else {
      setType(prefill?.type ?? 'expense');
      setAccountId(prefill?.accountId ?? accountsRef.current[0]?.id ?? null);
      setToAccountId(prefill?.toAccountId ?? null);
      setCategoryId(prefill?.categoryId ?? null);
      setAmount(prefill && prefill.amountMinor > 0 ? (prefill.amountMinor / 100).toString() : '');
      setNote(prefill?.note ?? '');
      setFrequency('monthly');
      setIntervalCount('1');
      setStartDate(prefill?.nextRunDate ?? today);
      setHasEndDate(false);
      setEndDate(addMonthsToIsoDate(today, 12));
    }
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
      : (pickableAccounts[0]?.id ?? null);

  const onTypeChange = (next: TransactionType) => {
    setType(next);
    setCategoryId(null);
    setOpen(next === 'transfer' ? null : 'category');
  };

  // A new rule keeps its prefilled day of the month until its start date is changed.
  const newAnchor = !editing && startDate === prefill?.nextRunDate ? prefill.anchorDay : undefined;

  const submit = async () => {
    setError(null);
    const amountMinor = toMinor(parseFloat(amount || '0'));
    if (!effectiveAccountId || !Number.isFinite(amountMinor) || amountMinor <= 0) {
      setError('Enter a valid amount and account');
      return;
    }
    if (type !== 'transfer' && !categoryId) {
      setError('Pick a category');
      return;
    }
    if (type === 'transfer' && (!toAccountId || toAccountId === effectiveAccountId)) {
      setError('Pick a different destination account');
      return;
    }
    if (hasEndDate && endDate < startDate) {
      setError('The end date is before the start date');
      return;
    }
    const interval = parseInt(intervalCount || '0', 10);
    if (!Number.isInteger(interval) || interval <= 0 || interval > MAX_INTERVAL[frequency]) {
      setError(`Repeat interval must be between 1 and ${MAX_INTERVAL[frequency]}`);
      return;
    }

    const input: RecurringRuleInput = {
      type,
      accountId: effectiveAccountId,
      toAccountId: type === 'transfer' ? toAccountId : null,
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
        if (editing) {
          await updateRecurringRule(editing.id, input);
        } else {
          await createRecurringRule(input);
        }
        await postRunsAlreadyDue(input);
        onSaved();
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
      'This changes its running status. Unsaved edits in this sheet won’t be saved.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: editing.active ? 'Pause' : 'Resume', onPress: () => void toggleActive() },
      ]
    );
  };

  // The calm-sheets sign-off (Direction C): a live card of the rule as it
  // will be logged, then two pages — what gets logged, and when.
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const cat = categoriesById.get(categoryId ?? '');
  // Judged on what the form opened with: picking another category must not uncover the saved amount.
  const source = editing ?? prefill;
  const sensitiveSource = !!source && isSavingsEntry(source, categoriesById, savingsAccountIdsOf(accounts));
  const accountName = (id: string | null) => accounts.find((a) => a.id === id)?.name;
  const interval = Math.min(MAX_INTERVAL[frequency], Math.max(1, parseInt(intervalCount || '1', 10) || 1));
  // An unchanged start keeps the rule's real day: a 31st rule now sitting on the 30th still previews the 31st.
  const previewAnchor =
    editing &&
    startDate === editing.nextRunDate &&
    frequency === editing.frequency &&
    interval === editing.intervalCount &&
    editing.anchorDay
      ? editing.anchorDay
      : (newAnchor ?? Number(startDate.slice(8)));
  const upcoming = !hasEndDate || startDate <= endDate ? [startDate] : [];
  let previewDate =
    editing &&
    startDate === editing.nextRunDate &&
    frequency === editing.frequency &&
    interval === editing.intervalCount
      ? (editing.scheduledDate ?? startDate)
      : startDate;
  while (upcoming.length < 3) {
    previewDate = advanceDate(previewDate, frequency, interval, previewAnchor);
    if (hasEndDate && previewDate > endDate) break;
    upcoming.push(previewDate);
  }
  const toggle = (which: 'account' | 'to' | 'category') => setOpen((o) => (o === which ? null : which));

  return (
    <SheetFlow visible={visible}>
      <ModalSheet
        flowPage
        backLabel={backLabel}
        dismissible={!saving}
        visible={visible && !occurrenceVisible}
        title={editing ? 'Edit scheduled entry' : 'New scheduled entry'}
        onClose={onClose}
        footer={
          <View style={f.footerCol}>
            {error && <Text style={styles.errorText}>{error}</Text>}
            <PrimaryButton
              title={saving ? 'Saving…' : editing ? 'Save changes' : 'Create'}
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
            cadenceLabel(frequency, interval),
            gluePiece(`next ${weekdayDayMonth(startDate)}`),
          ])}
          title={
            note ||
            (type === 'transfer'
              ? `${accountName(effectiveAccountId) ?? '—'} → ${accountName(toAccountId) ?? '…'}`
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
            onNavigate={onClose}
            sensitive={
              !!(
                categoriesById.get(editing.categoryId ?? '')?.isSensitive ||
                categoriesById.get(categoriesById.get(editing.categoryId ?? '')?.parentId ?? '')?.isSensitive
              )
            }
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
                    value={accountName(toAccountId) ?? 'Pick one'}
                    onPress={() => toggle('to')}
                    expanded={open === 'to'}
                    divider
                  />
                  {open === 'to' && (
                    <AccountChoices
                      accounts={offeredAccounts.filter((a) => a.id !== effectiveAccountId)}
                      selectedId={toAccountId}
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
                        variant="medal"
                        compact
                        searchable
                      />
                    </View>
                  )}
                </>
              )}
            </View>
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
                  label={editing.active ? 'Pause scheduled entry' : 'Resume scheduled entry'}
                  onPress={confirmActive}
                  disabled={saving}
                />
                <SheetLink label="Delete scheduled entry" onPress={confirmDelete} disabled={saving} />
              </InsightDisclosure>
            )}
          </>
        ) : (
          <>
            {editing?.active && (
              <SettingsRow
                icon="calendar"
                label="Manage next occurrence"
                value="Change or skip"
                onPress={() => {
                  if (!saving) setOccurrenceVisible(true);
                }}
              />
            )}
            <Text style={styles.fieldLabel}>Recording</Text>
            <SheetTabs
              options={[
                { label: 'Automatic', value: 'automatic' },
                { label: 'Confirm first', value: 'confirm' },
              ]}
              value={postingMode}
              onChange={setPostingMode}
            />
            <Text style={styles.hint}>
              {postingMode === 'confirm'
                ? 'Due entries stay planned until you record them. No automatic account movement.'
                : 'Due entries are recorded when Yume runs its catch-up.'}
            </Text>
            <SheetTabs options={FREQUENCIES} value={frequency} onChange={setFrequency} />
            <AmountField
              decimal={false}
              label={`Every how many ${frequencyNoun(frequency, 2)}`}
              value={intervalCount}
              onChangeText={setIntervalCount}
              placeholder="1"
            />
            <DateField
              label={editing ? 'Next entry on' : 'Starts on'}
              value={startDate}
              onChange={setStartDate}
            />
            <View style={styles.endDateRow}>
              <Text style={styles.fieldLabel}>Ends on a specific date</Text>
              <ToggleSwitch
                value={hasEndDate}
                onChange={setHasEndDate}
                accessibilityLabel="Ends on a specific date"
              />
            </View>
            {hasEndDate && (
              <DateField label="Ends on" value={endDate} onChange={setEndDate} minDate={startDate} />
            )}
            <Text style={[styles.fieldLabel, styles.upcomingLabel]}>Coming up</Text>
            <View style={styles.upcoming}>
              {upcoming.map((d, i) => (
                <DateTile key={d} iso={d} background={i === 0 ? shade(accent, 95) : undefined} />
              ))}
            </View>
          </>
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
