import { useFieldError } from '@/hooks/useFieldError';
import { FormError } from '@/components/FormError';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GLYPH } from '@/components/rowMetrics';
import { Text } from '@/components/Text';
import { getCachedCurrency } from '@/db/settings';
import { useFocusEffect } from 'expo-router';
import { pushOnce } from '@/lib/pushOnce';
import {
  getPersonLedger,
  addLedgerEntry,
  recordMoneyGivenToPerson,
  recordMoneyReceivedFromPerson,
  deleteLedgerEntry,
  restoreLedgerEntry,
  undoLedgerEntryEdit,
  renamePerson,
  removePerson,
  restorePerson,
  PersonWithBalance,
} from '@/db/people';
import { listAccounts, listCategories } from '@/db/ledger';
import { spendableAccountsOf, defaultCurrencyAccountsOf } from '@/lib/account';
import { listLoansForPerson } from '@/db/loans';
import { formatMoney, toMinor } from '@/lib/money';
import { roundedMinor, allocateRoundedMinor } from '@/lib/round';
import { Account, Category, Loan, PersonLedgerEntry } from '@/types';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ErrorBanner } from '@/components/ErrorBanner';
import { ModalSheet } from '@/components/ModalSheet';
import { SheetLink } from '@/components/SheetActions';
import { FormInput } from '@/components/FormInput';
import { DraftFigure } from '@/features/shared/DraftFigure';
import { SheetTabs } from '@/components/SheetTabs';
import { dayMonthYear } from '@/lib/dateLabels';
import { theme, modalFooterStyles as f } from '@/constants/theme';
import { useUndoToast } from '@/components/UndoToast';
import { haptics } from '@/lib/haptics';
import { PersonHistory } from './PersonHistory';
import { EditLedgerEntrySheet } from './EditLedgerEntrySheet';
import type { RowSnapshot } from '@/db/undoSnapshot';
import { friendCategory } from './people.helpers';
import { SettleForm } from './SettleForm';
import { createSettleForm } from './settleFormStore';
import { useConfirmClose } from '@/hooks/useConfirmClose';
import { useStableCallback } from '@/hooks/useStableCallback';
import { styles } from './people.styles';
import { errorMessage } from '@/lib/errorMessage';
import { withPressed } from '@/lib/pressed';
import { showAlert } from '@/components/AppDialog';
import { useStacked } from '@/hooks/useStacked';

const LOAN_STATUS: Record<Loan['status'], string> = {
  active: 'Active',
  closed: 'Closed',
  defaulted: 'Defaulted',
};

/** One person: their live balance, linked loans, a form to record money either way, and history. */
export function PersonDetailModal({
  person,
  onClose,
  onChanged,
}: {
  person: PersonWithBalance;
  onClose: () => void;
  /** May be async: the sheet waits for it before it finishes. */
  onChanged: () => void | Promise<void>;
}) {
  const { show: showUndo } = useUndoToast();
  const stacked = useStacked();
  const [ledger, setLedger] = useState<PersonLedgerEntry[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [linkedLoans, setLinkedLoans] = useState<Loan[]>([]);
  // What is typed on the Settle page lives outside the sheet's state: a digit redraws that page, not the sheet.
  const [form] = useState(createSettleForm);
  const [saving, setSaving] = useState(false);
  // Which of the two buttons was pressed, so only that one shows it is working.
  const [savingSign, setSavingSign] = useState<1 | -1>(1);
  const [error, setError] = useState<string | null>(null);
  const problem = useFieldError<'amount'>(error, setError);
  const [tab, setTab] = useState<'settle' | 'history'>('settle');

  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadedPersonId, setLoadedPersonId] = useState<string | null>(null);
  const running = useRef(false);
  // The name as saved (the `person` prop is a snapshot), and what is typed while renaming.
  const [name, setName] = useState(person.name);
  const [draftName, setDraftName] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  // The history entry open in the edit sheet.
  const [editing, setEditing] = useState<PersonLedgerEntry | null>(null);
  const detailsLoaded = loadedPersonId === person.id;

  // Latest load wins, and closing the sheet voids any in flight, so a slow earlier fetch can't overwrite
  // fresher figures or set state after unmount.
  const loadTicket = useRef(0);
  useEffect(
    () => () => {
      loadTicket.current += 1;
    },
    []
  );
  const load = useCallback(async () => {
    const ticket = ++loadTicket.current;
    try {
      const [led, accs, cats, loans] = await Promise.all([
        getPersonLedger(person.id),
        listAccounts(),
        listCategories(),
        listLoansForPerson(person.id),
      ]);
      if (ticket !== loadTicket.current) return;
      setLedger(led);
      // Cash moving to or from a friend is income or spending, which a savings account can't take (as on Add).
      setAccounts(defaultCurrencyAccountsOf(spendableAccountsOf(accs)));
      setCategories(cats);
      setLinkedLoans(loans);
      setLoadedPersonId(person.id);
      setLoadError(null);
    } catch (e) {
      if (ticket !== loadTicket.current) return;
      setLoadError(errorMessage(e));
    }
  }, [person.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  // Derived from the live ledger, not the `person` prop, which is a snapshot from when the modal opened and
  // goes stale once a new entry is recorded.
  const currency = getCachedCurrency();
  // Show each history entry rounded so the running list adds up to the
  // rounded balance shown at the top of the sheet.
  const knownMinor = person.balanceMinor;
  const { dispEntryAmounts, dispBalanceMinor, balanceMinor } = useMemo(() => {
    const amounts = new Array<number>(ledger.length);
    for (const code of new Set(ledger.map((e) => e.currency ?? currency))) {
      const indexes = ledger.flatMap((e, i) => ((e.currency ?? currency) === code ? [i] : []));
      const rounded = allocateRoundedMinor(indexes.map((i) => ledger[i].amountMinor));
      indexes.forEach((index, i) => {
        amounts[index] = rounded[i];
      });
    }
    const balance = detailsLoaded
      ? amounts.reduce((sum, v, i) => ((ledger[i].currency ?? currency) === currency ? sum + v : sum), 0)
      : roundedMinor(knownMinor);
    // To the paisa: what settling up has to clear, or a few paise would stay owed and keep them from being removed.
    const exact = detailsLoaded
      ? ledger.reduce((sum, e) => ((e.currency ?? currency) === currency ? sum + e.amountMinor : sum), 0)
      : knownMinor;
    return { dispEntryAmounts: amounts, dispBalanceMinor: balance, balanceMinor: exact };
  }, [ledger, currency, detailsLoaded, knownMinor]);

  // "They owe more" (sign 1) with an account means cash left it: recorded as a real expense transaction plus
  // the ledger entry, not a bookkeeping-only IOU. Likewise "They repaid" (sign -1) is real income into it.
  const record = async (sign: 1 | -1) => {
    if (running.current || !detailsLoaded || loadError) return;
    setError(null);
    const { amount, note, dateIso: date, accountId } = form.get();
    const amountMinor = toMinor(Number(amount || '0'));
    if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
      problem.fail('amount', 'Enter a valid amount');
      return;
    }
    running.current = true;
    setSavingSign(sign);
    setSaving(true);
    try {
      if (accountId) {
        // A dedicated category, not "Miscellaneous"/"Other Income", so friend transactions stand out in
        // Transactions and don't inflate an unrelated catch-all total.
        const category = friendCategory(categories, sign);
        if (!category) {
          throw new Error(
            `The “Friends & Family” ${sign === 1 ? 'expense' : 'income'} category is missing. Choose “Balance only” instead, or add that category.`
          );
        }
        if (sign === 1) {
          await recordMoneyGivenToPerson({
            personId: person.id,
            accountId,
            categoryId: category.id,
            amountMinor,
            date,
            note,
          });
        } else {
          await recordMoneyReceivedFromPerson({
            personId: person.id,
            accountId,
            categoryId: category.id,
            amountMinor,
            date,
            note,
          });
        }
      } else {
        await addLedgerEntry({ personId: person.id, amountMinor: amountMinor * sign, date, note });
      }
      haptics.confirm();
      form.clear();
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
      running.current = false;
      return;
    }
    // The entry is saved. A failed refresh must not read as a failed save, or a retry would record it twice.
    try {
      await load();
      await onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
      running.current = false;
    }
  };

  // Deleting from the ledger side (not Transactions, which only reaches entries with a linked transaction)
  // also covers "just adjust balance" entries.
  const runDeleteEntry = async (entry: PersonLedgerEntry) => {
    if (running.current || !detailsLoaded || loadError) return;
    running.current = true;
    setSaving(true);
    try {
      const snapshot = await deleteLedgerEntry(entry.id);
      haptics.warn();
      // The entry is gone, so a failed refresh must not hide the Undo or read as a failed delete.
      try {
        await onChanged();
      } catch {
        // The parent refreshes again on focus.
      }
      // The Undo is drawn on the screen behind this sheet, so the sheet has to close for it to be seen and pressed.
      onClose();
      showUndo(entry.note ? `Deleted “${entry.note}”` : 'Deleted entry', async () => {
        await restoreLedgerEntry(snapshot);
        await onChanged();
      });
    } catch (e) {
      showAlert('Couldn’t delete entry', errorMessage(e));
    } finally {
      setSaving(false);
      running.current = false;
    }
  };

  const onEdited = async (before: RowSnapshot[]) => {
    setEditing(null);
    haptics.confirm();
    try {
      await onChanged();
    } catch {
      // The parent refreshes again on focus.
    }
    // As after a delete: the Undo is drawn on the screen behind this sheet.
    onClose();
    showUndo('Entry updated', async () => {
      await undoLedgerEntryEdit(before);
      await onChanged();
    });
  };

  const openLoan = (loan: Loan) => {
    onClose();
    pushOnce(`/loans?loan=${loan.id}`);
  };

  // A "just adjust balance" entry is one row, deleted instantly; one with a linked transaction cascades (that
  // transaction goes, balances update), so it gets an extra confirm.
  const onDeleteEntry = (entry: PersonLedgerEntry) => {
    if (!entry.transactionId) {
      void runDeleteEntry(entry);
      return;
    }
    showAlert(
      'Delete this entry?',
      'Its entry in Activity goes too, and the account balance with it. You can undo this right after.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => runDeleteEntry(entry) },
      ]
    );
  };

  const askThenClose = useConfirmClose(() => {
    const { amount, note } = form.get();
    return !!amount.trim() || !!note.trim() || (draftName !== null && draftName.trim() !== name);
  }, onClose);

  // Nothing owed in any currency, which is what removing someone needs.
  const allSquare = useMemo(() => {
    const totals = new Map<string, number>();
    for (const e of ledger) {
      const code = e.currency ?? currency;
      totals.set(code, (totals.get(code) ?? 0) + e.amountMinor);
    }
    return [...totals.values()].every((total) => total === 0);
  }, [ledger, currency]);

  const saveName = async () => {
    if (running.current || draftName === null) return;
    running.current = true;
    setSaving(true);
    setNameError(null);
    try {
      await renamePerson(person.id, draftName);
      setName(draftName.trim());
      setDraftName(null);
      haptics.confirm();
      await onChanged();
    } catch (e) {
      setNameError(errorMessage(e));
    } finally {
      setSaving(false);
      running.current = false;
    }
  };

  const runRemove = async () => {
    if (running.current) return;
    running.current = true;
    setSaving(true);
    try {
      await removePerson(person.id);
      haptics.warn();
      try {
        await onChanged();
      } catch {
        // The parent refreshes again on focus.
      }
      onClose();
      showUndo(`Removed “${name}”`, async () => {
        await restorePerson(person.id);
        await onChanged();
      });
    } catch (e) {
      showAlert('Couldn’t remove them', errorMessage(e));
    } finally {
      setSaving(false);
      running.current = false;
    }
  };

  const confirmRemove = () =>
    showAlert(
      `Remove ${name}?`,
      'They leave Friends & family. Past entries and linked loans stay. You can undo this right after.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: runRemove },
      ]
    );

  // Worded from where the balance stands, the likelier one last: when you owe them, paying back is the main action.
  const actions: { sign: 1 | -1; title: string }[] =
    balanceMinor < 0
      ? [
          { sign: -1, title: 'I owe more' },
          { sign: 1, title: 'I paid them back' },
        ]
      : [
          { sign: 1, title: 'They owe more' },
          { sign: -1, title: 'They repaid' },
        ];

  // One function for the history's rows and menu, so they are not drawn again for each render of the sheet.
  const onDelete = useStableCallback(onDeleteEntry);

  return (
    <ModalSheet
      dismissible={!saving}
      visible
      title="Friends & family"
      onClose={askThenClose}
      footer={
        tab === 'history' ? (
          <PrimaryButton
            title="Settle up"
            onPress={() => setTab('settle')}
            disabled={saving || !detailsLoaded || !!loadError}
          />
        ) : (
          <View style={f.footerCol}>
            <FormError message={problem.rest} />
            <View style={[f.footerRow, stacked && styles.footerStack]}>
              {actions.map(({ sign, title }, i) => (
                <PrimaryButton
                  key={title}
                  loading={saving && savingSign === sign}
                  title={saving && savingSign === sign ? 'Saving…' : title}
                  variant={i === 0 ? 'secondary' : 'primary'}
                  onPress={() => record(sign)}
                  disabled={saving || !detailsLoaded || !!loadError}
                  style={[f.footerBtn, stacked && styles.footerStackButton]}
                />
              ))}
            </View>
          </View>
        )
      }
    >
      {/* The balance, green when they owe you and red when you owe them, then two pages: record money
          either way, and the history. */}
      <DraftFigure
        kicker={dispBalanceMinor > 0 ? 'Owes you' : dispBalanceMinor < 0 ? 'You owe' : 'All square'}
        figure={formatMoney(Math.abs(dispBalanceMinor))}
        figureColor={
          dispBalanceMinor > 0
            ? theme.colors.incomeText
            : dispBalanceMinor < 0
              ? theme.colors.expenseText
              : undefined
        }
        per="balance"
        title={name}
        meta={
          !detailsLoaded
            ? loadError
              ? 'Latest details unavailable'
              : 'Loading latest details…'
            : ledger.length === 0
              ? 'No entries yet'
              : `${ledger.length} ${ledger.length === 1 ? 'entry' : 'entries'} · last ${dayMonthYear(ledger[0].date)}`
        }
      />
      {loadError && (
        <ErrorBanner
          placement="flush"
          title="Couldn’t load the latest details"
          detail={loadError}
          onRetry={load}
        />
      )}
      <SheetTabs
        options={[
          { label: 'Settle', value: 'settle' },
          { label: 'History', value: 'history' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'history' && linkedLoans.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Linked loans</Text>
          {linkedLoans.map((loan, i) => (
            <Pressable
              key={loan.id}
              style={withPressed([styles.row, i > 0 && styles.rowDivider])}
              onPress={() => openLoan(loan)}
              accessibilityRole="button"
            >
              <IconBadge>
                <CategoryGlyph name="hand-coin-outline" size={ROW_GLYPH} color={badgeInk()} />
              </IconBadge>
              <View style={styles.detailCopy}>
                <Text style={styles.rowLabel} numberOfLines={2}>
                  {loan.direction === 'borrowed' ? 'You borrowed' : 'You lent'} ·{' '}
                  {(loan.interestRateAnnualBp / 100).toFixed(2)}%
                </Text>
                <Text style={styles.rowSub}>{LOAN_STATUS[loan.status]}</Text>
              </View>
              <Text style={styles.rowValue}>{formatMoney(roundedMinor(loan.outstandingPrincipalMinor))}</Text>
              <Feather name="chevron-right" size={15} color={theme.colors.textSecondary} />
            </Pressable>
          ))}
          <Text style={styles.hintText}>Loans are not part of the balance above.</Text>
        </>
      )}

      {tab === 'settle' && (
        <SettleForm
          form={form}
          accounts={accounts}
          balanceMinor={balanceMinor}
          amountError={problem.at('amount')}
        />
      )}

      {tab === 'history' && (
        <PersonHistory
          ledger={ledger}
          amounts={dispEntryAmounts}
          loaded={detailsLoaded}
          loadError={loadError}
          saving={saving}
          onEdit={setEditing}
          onDelete={onDelete}
        />
      )}

      {draftName !== null ? (
        <View>
          <FormInput
            label="Name"
            value={draftName}
            onChangeText={setDraftName}
            maxLength={80}
            autoCapitalize="words"
            autoFocus
          />
          <FormError message={nameError} style={styles.nameError} />
          <PrimaryButton
            title="Save name"
            variant="secondary"
            compact
            onPress={saveName}
            disabled={saving || !draftName.trim()}
          />
        </View>
      ) : (
        <SheetLink
          label="Rename"
          danger={false}
          disabled={saving || !detailsLoaded}
          onPress={() => {
            setNameError(null);
            setDraftName(name);
          }}
        />
      )}
      {detailsLoaded && !loadError && allSquare && draftName === null && (
        <SheetLink label={`Remove ${name}`} disabled={saving} onPress={confirmRemove} />
      )}
      {editing && (
        <EditLedgerEntrySheet entry={editing} onClose={() => setEditing(null)} onSaved={onEdited} />
      )}
    </ModalSheet>
  );
}
