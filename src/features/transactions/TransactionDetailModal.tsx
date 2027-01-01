import { investRole, investTypeLabel, investmentIdsOf } from '@/lib/investment';
import { SheetFlow } from '@/components/SheetFlow';
import { useEffect, useMemo, useState } from 'react';
import { View, Pressable, AccessibilityInfo } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { withPressed } from '@/lib/pressed';
import { useFontScale } from '@/hooks/useFontScale';
import { Text } from '@/components/Text';
import { findSameSchedule, getEntryRule, type EntryRule } from '@/db/entryRule';
import { getTransactionLink, type TransactionLink } from '@/db/ledger';
import { Account, Category, Transaction } from '@/types';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Amount } from '@/components/Amount';
import { ModalSheet } from '@/components/ModalSheet';
import { StatusBadge } from '@/components/StatusBadge';
import { EntryHero } from './EntryHero';
import { SettingsRow } from '@/components/SettingsRow';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GLYPH } from '@/components/rowMetrics';
import { theme } from '@/constants/theme';
import { useAccent } from '@/theme/AccentContext';
import { screenStyles as h } from '@/components/screenStyles';
import { savingsAccountIdsOf } from '@/lib/account';
import { isSavingsEntry } from '@/lib/privateSummary';
import { parentNameOf } from '@/lib/categoryLabel';
import { entryDateLabel } from './transactions.helpers';
import { weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { haptics } from '@/lib/haptics';
import { dayOfIsoDate, toLocalIsoDate, nextMonthlyDateAfter } from '@/lib/date';
import { EntryLinkNote } from './EntryLinkNote';
import { RefundTracker } from './RefundTracker';
import { SplitPaymentCard } from './SplitPaymentCard';
import { useEntryActions } from './useEntryActions';
import { RuleModal } from '@/features/recurring/RuleModal';
import { styles } from './transactions.styles';
import { useReturnOrPush } from '@/hooks/useReturnOrPush';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { getSplitParts } from '@/db/splits';
import { useUnlockToReveal } from '@/hooks/useUnlockToReveal';
import { showAlert } from '@/components/AppDialog';

export function TransactionDetailModal({
  tx,
  accounts,
  categories,
  onClose,
  onEdit,
  onChanged,
}: {
  tx: Transaction | null;
  accounts: Account[];
  categories: Category[];
  onClose: () => void;
  onEdit: (tx: Transaction) => void;
  onChanged: () => void;
}) {
  const returnOrPush = useReturnOrPush();
  const { reveal } = useUnlockToReveal();
  const { secondary } = useAccent();
  const [link, setLink] = useState<TransactionLink | undefined>(undefined);
  // The link lookup failed: stop saying "Checking…" and treat the entry as plain, so Edit stays usable.
  const [linkFailed, setLinkFailed] = useState(false);
  const [ruleOpen, setRuleOpen] = useState(false);
  // Set once this entry has been scheduled from here: the sheet says so, and doesn't offer to do it twice.
  const [scheduled, setScheduled] = useState<string | null>(null);
  // The schedule that recorded this entry: undefined while it is looked up, null when there is none (any more).
  const [from, setFrom] = useState<EntryRule | null | undefined>(undefined);
  // The rule sheet is open on that schedule, rather than on a new one made from this entry.
  const [fromOpen, setFromOpen] = useState(false);
  // A running schedule just like this entry, which can be opened instead of making a second one.
  const [same, setSame] = useState<EntryRule | null>(null);
  const [sameOpen, setSameOpen] = useState(false);
  const [refundRequest, setRefundRequest] = useState<{
    transactionId: string;
    sequence: number;
    mode: 'expect' | 'receive';
  }>();
  // Delete asks once in place before it deletes; it settles back after a moment untouched.
  const [askDelete, setAskDelete] = useState(false);
  // Three across leave "Log today" less than a third of the row; past the reflow size each gets its own row.
  const fontScale = useFontScale();
  const wideActions = fontScale > theme.accessibility.reflowFontScale;
  // The icon and padding of one quick action, and its longest word: past the default size only two fit side by side.
  const quickMinWidth = 46 + Math.ceil(54 * fontScale);
  useEffect(() => {
    if (!askDelete) return;
    const t = setTimeout(() => setAskDelete(false), 3000);
    return () => clearTimeout(t);
  }, [askDelete]);

  // "Schedule": the same entry, monthly, from its next same day of the month still ahead. Memoised, as the rule form
  // resets whenever this changes.
  const rulePrefill = useMemo(() => {
    if (!tx) return undefined;
    const next = nextMonthlyDateAfter(tx.date, toLocalIsoDate(new Date()));
    return {
      type: tx.type,
      accountId: tx.accountId,
      toAccountId: tx.toAccountId,
      categoryId: tx.categoryId,
      amountMinor: tx.amountMinor,
      note: tx.note,
      nextRunDate: next,
      anchorDay: dayOfIsoDate(tx.date),
    };
  }, [tx]);

  useEffect(() => {
    setAskDelete(false);
    setRuleOpen(false);
    setSameOpen(false);
    setScheduled(null);
    setRefundRequest(undefined);
    setLinkFailed(false);
    setLink(undefined);
    if (!tx) return;
    let alive = true;
    getTransactionLink(tx.id)
      .then((l) => {
        if (alive) setLink(l);
      })
      .catch(() => {
        if (!alive) return;
        setLinkFailed(true);
        setLink(null);
      });
    return () => {
      alive = false;
    };
  }, [tx]);

  const ruleId = tx?.ruleId ?? null;
  useEffect(() => {
    setFrom(ruleId ? undefined : null);
    setFromOpen(false);
    setSame(null);
    if (!tx) return;
    let alive = true;
    // Not being able to look must not stand in the way of scheduling it.
    findSameSchedule(tx).then(
      (found) => {
        if (alive) setSame(found);
      },
      () => {}
    );
    if (!ruleId)
      return () => {
        alive = false;
      };
    getEntryRule(ruleId)
      .then((found) => {
        if (alive) setFrom(found);
      })
      // Left unknown: a second schedule for the same payment is not offered on a guess.
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [tx, ruleId]);

  const actions = useEntryActions(tx, onChanged);
  const { busy } = actions;

  if (!tx) return null;

  const cat = categories.find((c) => c.id === tx.categoryId);
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const parentName = parentNameOf(tx.categoryId, categoriesById);
  const account = accounts.find((a) => a.id === tx.accountId);
  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? '—';
  const transfer = tx.type === 'transfer';
  const savingsAccountIds = savingsAccountIdsOf(accounts);
  const sensitiveEntry = (entry: Transaction) => isSavingsEntry(entry, categoriesById, savingsAccountIds);

  /** The edit form shows the amounts as typed, so a hidden one is unlocked first. A split opens with all its parts. */
  const edit = async () => {
    let hidden = sensitiveEntry(tx);
    // Parts that can't be read count as hidden.
    if (!hidden && tx.splitId) {
      hidden = await getSplitParts(tx.splitId).then(
        (parts) => parts.some(sensitiveEntry),
        () => true
      );
    }
    if (!hidden || (await reveal())) onEdit(tx);
  };

  const openFrom = () => {
    setFromOpen(true);
    setRuleOpen(true);
  };
  /** A new schedule from this entry, unless one just like it is running: then that is said first. */
  const schedule = () => {
    if (!same) {
      setRuleOpen(true);
      return;
    }
    showAlert(
      'Already scheduled',
      `${same.name} is scheduled with the same amount, next on ${weekdayDayMonthMaybeYear(same.rule.nextRunDate)}. A second one would record it twice.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Add another', onPress: () => setRuleOpen(true) },
        {
          text: 'Open it',
          onPress: () => {
            setSameOpen(true);
            setRuleOpen(true);
          },
        },
      ]
    );
  };
  /** Changed, paused, deleted or put back: the row shows, and opens, the schedule as it is now. */
  const rereadFrom = () => {
    if (tx.ruleId) void getEntryRule(tx.ruleId).then(setFrom, () => {});
    void findSameSchedule(tx).then(setSame, () => {});
    emitTransactionsChanged();
  };
  const closeRule = () => {
    setRuleOpen(false);
    setFromOpen(false);
    setSameOpen(false);
  };

  // The entry card, contextual actions and details share one scrollable sheet.
  // Delete remains beside Edit, with inline confirmation and undo.
  const canEdit = link === null;
  // A purchase with a tracked refund can be corrected, but not deleted from under its refund.
  const canCorrect = canEdit || (link?.kind === 'refund-expected' && !tx.splitId);
  // New entries (again today, or on a schedule) only go on accounts still in use, never an archived one.
  const isActive = (id: string | null) => {
    const a = id ? accounts.find((acc) => acc.id === id) : undefined;
    return !!a && !a.archived;
  };
  const canRepeat =
    canEdit && !tx.splitId && isActive(tx.accountId) && (!transfer || isActive(tx.toAccountId));
  const moreActions = [
    canRepeat && {
      icon: 'rotate-ccw' as const,
      short: 'Log today',
      label: 'Log again today',
      sub:
        tx.type === 'expense' || tx.isRefund
          ? 'Same amount, account and label'
          : 'Same amount, account and note',
      onPress: actions.logAgainToday,
    },
    canRepeat &&
      !tx.isRefund &&
      // One that a schedule recorded already has its schedule: a second would record it twice.
      from === null &&
      !scheduled && {
        icon: 'repeat' as const,
        short: 'Schedule',
        label: 'Schedule it',
        sub: 'Yume logs it for you on a schedule',
        onPress: schedule,
      },
    (canEdit || link?.kind === 'refund-expected') &&
      tx.type === 'expense' &&
      !tx.isRefund && {
        icon: 'corner-down-left' as const,
        short: 'Refund',
        label: 'Refund options',
        sub: 'Record a refund, or track one you expect',
        onPress: () =>
          showAlert('Refund', 'Has the money arrived, or are you expecting it later?', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Received now',
              // Recorded on the purchase, so it is saved once and never comes to more than it cost.
              onPress: () =>
                setRefundRequest((current) => ({
                  sequence: (current?.sequence ?? 0) + 1,
                  transactionId: tx.id,
                  mode: 'receive',
                })),
            },
            {
              text: 'Expecting later',
              onPress: () =>
                setRefundRequest((current) => ({
                  transactionId: tx.id,
                  sequence: (current?.sequence ?? 0) + 1,
                  mode: 'expect',
                })),
            },
          ]),
      },
  ].filter((a) => !!a);
  const investmentIds = investmentIdsOf(accounts);
  const role = investRole(tx, investmentIds);
  const kind =
    investTypeLabel(tx, investmentIds) ??
    (transfer ? 'Transfer' : tx.isRefund ? 'Refund' : tx.type === 'income' ? 'Income' : 'Expense');
  const route = transfer ? `${accountName(tx.accountId)} → ${accountName(tx.toAccountId!)}` : null;
  /** The category name on the card opens its page; from that page's own sheet, closing is enough. */
  const openCategory = () => {
    if (!cat) return;
    onClose();
    returnOrPush({ name: 'category/[id]', params: { id: cat.id } }, `/category/${cat.id}`);
  };

  return (
    <SheetFlow key={tx.id}>
      <ModalSheet
        flowPage
        visible={!ruleOpen}
        title="Entry details"
        dismissible={!busy}
        onClose={onClose}
        footer={
          canCorrect ? (
            <View style={styles.detailFoot}>
              <PrimaryButton
                title="Edit"
                onPress={edit}
                disabled={busy}
                textColor={theme.colors.background}
                style={styles.detailEdit}
              />
              {/* Asks once in place ("Delete?"), then deletes with an undo. */}
              {canEdit && (
                <Pressable
                  onPress={() => {
                    if (!askDelete) {
                      haptics.tap();
                      // A scheduled entry asks about its run instead of "Delete?".
                      if (tx.ruleId && !tx.splitId)
                        void actions.askScheduledDelete().then((asked) => {
                          if (!asked) setAskDelete(true);
                        });
                      else setAskDelete(true);
                      return;
                    }
                    void actions.remove();
                  }}
                  disabled={busy}
                  hitSlop={4}
                  style={withPressed([styles.deleteBtn, askDelete && styles.deleteBtnAsk])}
                  accessibilityRole="button"
                  accessibilityLabel={askDelete ? 'Delete, tap again to confirm' : 'Delete entry'}
                >
                  <Feather
                    name="trash-2"
                    size={18}
                    color={askDelete ? theme.colors.onInk : theme.colors.expense}
                  />
                  {askDelete && (
                    <Text style={styles.deleteAskText}>{tx.splitId ? 'Delete split?' : 'Delete?'}</Text>
                  )}
                </Pressable>
              )}
            </View>
          ) : link?.kind === 'refund-received' ? (
            <PrimaryButton
              title="Undo refund receipt"
              loading={busy}
              variant="secondary"
              onPress={() => actions.undoRefund(link.receiptId)}
            />
          ) : link?.kind === 'loan' ? (
            <PrimaryButton
              title="Undo payment"
              loading={busy}
              variant="secondary"
              onPress={() => actions.undoLoanPayment(link.loanPaymentId)}
            />
          ) : link?.kind === 'person' ? (
            <PrimaryButton
              title="Undo entry"
              loading={busy}
              variant="secondary"
              onPress={actions.undoPersonEntry}
            />
          ) : undefined
        }
      >
        <EntryHero
          hue={transfer ? secondary : (cat?.color ?? theme.colors.textMuted)}
          icon={
            role === 'invest'
              ? 'trending-up'
              : role === 'withdraw'
                ? 'trending-down'
                : transfer
                  ? 'swap-horizontal'
                  : (cat?.icon ?? 'tag')
          }
          kicker={transfer || !parentName ? kind : `${kind} · ${parentName}`}
          amount={
            <>
              {tx.type === 'expense' ? '−' : tx.type === 'income' ? '+' : ''}
              <Amount
                minor={tx.amountMinor}
                sensitive={sensitiveEntry(tx)}
                currency={account?.currency}
                exact
              />
            </>
          }
          amountColor={tx.type === 'income' ? theme.colors.incomeText : theme.colors.textPrimary}
          title={route ?? cat?.name ?? kind}
          meta={
            route
              ? entryDateLabel(tx.date, new Date())
              : `${entryDateLabel(tx.date, new Date())} · ${accountName(tx.accountId)}`
          }
          onPressTitle={cat && !transfer ? openCategory : undefined}
          titleLabel={cat ? `Open ${cat.name} category` : undefined}
        />

        {(tx.splitId ||
          link?.kind === 'loan' ||
          link?.kind === 'person' ||
          link?.kind === 'refund-expected' ||
          link?.kind === 'refund-received') && (
          <View style={styles.entryBadges}>
            {tx.splitId && <StatusBadge label="Split payment" />}
            {link?.kind === 'loan' && <StatusBadge label="Loan payment" />}
            {link?.kind === 'person' && <StatusBadge label="Linked to person" />}
            {(link?.kind === 'refund-expected' || link?.kind === 'refund-received') && (
              <StatusBadge label="Refund tracking" />
            )}
          </View>
        )}

        {tx.type === 'expense' && (link === null || link?.kind === 'refund-expected') && (
          <RefundTracker
            sensitive={sensitiveEntry(tx)}
            key={tx.id}
            transaction={tx}
            accounts={accounts}
            onChanged={onChanged}
            request={refundRequest?.transactionId === tx.id ? refundRequest : undefined}
          />
        )}
        {/* What you can do with it, right under the amount: no second page to find it on. */}
        {moreActions.length > 0 && (
          <View style={styles.quickRow}>
            {moreActions.map((a) => (
              <Pressable
                key={a.label}
                onPress={busy ? undefined : a.onPress}
                disabled={busy}
                style={withPressed([
                  styles.quickBtn,
                  { minWidth: quickMinWidth },
                  wideActions && styles.quickBtnWide,
                ])}
                accessibilityRole="button"
                accessibilityLabel={a.label}
                accessibilityHint={a.sub}
              >
                <IconBadge>
                  <Feather name={a.icon} size={ROW_GLYPH} color={badgeInk()} />
                </IconBadge>
                <Text style={styles.quickText}>{a.short}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {!!tx.note && (
          <View style={[h.card, h.cardInSheet]}>
            <SettingsRow
              icon="note-text-outline"
              iconBg={theme.colors.idGold}
              field
              label={tx.type === 'expense' || tx.isRefund ? 'Label' : 'Note'}
              sub={tx.note}
            />
          </View>
        )}

        {from && (
          <View style={[h.card, h.cardInSheet]}>
            <SettingsRow
              icon="calendar-sync"
              iconBg={theme.colors.idGold}
              field
              label="From Scheduled"
              sub={from.name}
              onPress={busy ? undefined : openFrom}
            />
          </View>
        )}

        {tx.splitId && (
          <SplitPaymentCard
            tx={tx}
            accounts={accounts}
            categoriesById={categoriesById}
            sensitive={sensitiveEntry}
          />
        )}

        <EntryLinkNote link={link} failed={linkFailed} />
        {scheduled && <Text style={styles.hintText}>{scheduled}</Text>}
      </ModalSheet>
      <RuleModal
        backLabel="Back to entry"
        visible={ruleOpen}
        editing={sameOpen && same ? same.rule : fromOpen && from ? from.rule : null}
        accounts={accounts}
        categories={categories}
        prefill={rulePrefill}
        onClose={closeRule}
        onSaved={(saved) => {
          closeRule();
          if (fromOpen || sameOpen) {
            rereadFrom();
            return;
          }
          haptics.confirm();
          const said = saved
            ? `Scheduled from ${weekdayDayMonthMaybeYear(saved.nextRunDate)}.`
            : 'Scheduled.';
          setScheduled(said);
          void AccessibilityInfo.announceForAccessibility(said);
          // The sheet closes back onto the same screen, so nothing refocuses to show the new payment.
          emitTransactionsChanged();
        }}
        onDeleted={() => {
          closeRule();
          rereadFrom();
        }}
      />
    </SheetFlow>
  );
}
