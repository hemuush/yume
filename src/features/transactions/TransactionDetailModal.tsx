import { useSaveOnce } from '@/hooks/useSaveOnce';
import { investRole, investmentIdsOf } from '@/lib/investment';
import { SheetFlow } from '@/components/SheetFlow';
import { useEffect, useMemo, useState } from 'react';
import { View, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { withPressed } from '@/lib/pressed';
import { useFontScale } from '@/hooks/useFontScale';
import { Text } from '@/components/Text';
import {
  createTransaction,
  deleteTransaction,
  restoreTransaction,
  getTransactionLink,
  TransactionLink,
} from '@/db/ledger';
import { undoInstallmentPayment } from '@/db/loans';
import { undoPersonTransaction } from '@/db/people';
import { Account, Category, Transaction } from '@/types';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Amount } from '@/components/Amount';
import { ModalSheet } from '@/components/ModalSheet';
import { StatusBadge } from '@/components/StatusBadge';
import { EntryHero } from './EntryHero';
import { SettingsRow } from '@/components/SettingsRow';
import { theme } from '@/constants/theme';
import { screenStyles as h } from '@/components/screenStyles';
import { savingsAccountIdsOf } from '@/lib/account';
import { isSavingsEntry } from '@/lib/privateSummary';
import { categorySentence, parentNameOf } from '@/lib/categoryLabel';
import { entryDateLabel } from './transactions.helpers';
import { useUndoToast } from '@/components/UndoToast';
import { haptics } from '@/lib/haptics';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { dayOfIsoDate, toLocalIsoDate, nextMonthlyDateAfter } from '@/lib/date';
import { RefundTracker } from './RefundTracker';
import { undoRefundReceipt } from '@/db/refundTracking';
import { RuleModal } from '@/features/recurring/RuleModal';
import { styles } from './transactions.styles';
import { errorMessage } from '@/lib/errorMessage';
import { useReturnOrPush } from '@/hooks/useReturnOrPush';
import { getSplitParts, deleteSplit, restoreSplit } from '@/db/splits';
import { formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useUnlockToReveal } from '@/hooks/useUnlockToReveal';
import { useAccent } from '@/theme/AccentContext';
import { pushOnce } from '@/lib/pushOnce';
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
  const { hideAmounts } = usePrivacy();
  const { reveal } = useUnlockToReveal();
  const { show: showUndo } = useUndoToast();
  const { secondary } = useAccent();
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const [link, setLink] = useState<TransactionLink | undefined>(undefined);
  // The link lookup failed: stop saying "Checking…" and treat the entry as plain, so Edit stays usable.
  const [linkFailed, setLinkFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [refundRequest, setRefundRequest] = useState<{
    transactionId: string;
    sequence: number;
    mode: 'expect' | 'receive';
  }>();
  // Delete asks once in place before it deletes; it settles back after a moment untouched.
  const [askDelete, setAskDelete] = useState(false);
  // Three across leave "Recurring" less than a third of the row; past the reflow size each gets its own row.
  const wideActions = useFontScale() > theme.accessibility.reflowFontScale;
  useEffect(() => {
    if (!askDelete) return;
    const t = setTimeout(() => setAskDelete(false), 3000);
    return () => clearTimeout(t);
  }, [askDelete]);

  // "Make it recurring": the same entry, monthly, from its next same day of
  // the month still ahead. Memoised — the rule form resets whenever this changes.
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

  // A split part shows the whole payment it belongs to.
  const [splitParts, setSplitParts] = useState<Transaction[] | null>(null);
  useEffect(() => {
    setSplitParts(null);
    if (!tx?.splitId) return;
    let alive = true;
    getSplitParts(tx.splitId)
      .then((parts) => {
        if (alive) setSplitParts(parts);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [tx]);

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
    const hidden = sensitiveEntry(tx) || (!!tx.splitId && (!splitParts || splitParts.some(sensitiveEntry)));
    if (!hidden || (await reveal())) onEdit(tx);
  };

  /** Saves the same entry for today, with an undo — like ↻ Repeat on Add. */
  const logAgainToday = () =>
    runAction(async () => {
      setBusy(true);
      try {
        const again = await createTransaction({
          type: tx.type,
          accountId: tx.accountId,
          toAccountId: tx.toAccountId,
          categoryId: tx.categoryId,
          amountMinor: tx.amountMinor,
          date: toLocalIsoDate(new Date()),
          note: tx.note,
          // A refund logged again is still a refund, not ordinary income.
          isRefund: tx.isRefund,
          paymentMode: tx.paymentMode,
        });
        haptics.confirm();
        emitTransactionsChanged();
        onChanged();
        showUndo('Logged again for today', async () => {
          await deleteTransaction(again.id, { keep: false });
          emitTransactionsChanged();
          onChanged();
        });
      } catch (e) {
        showAlert('Couldn’t log it', errorMessage(e));
      } finally {
        setBusy(false);
      }
    });

  const confirmDelete = () =>
    runAction(async () => {
      setBusy(true);
      try {
        if (tx.splitId) {
          // One payment: every part goes together, and comes back together.
          const snapshots = await deleteSplit(tx.splitId);
          haptics.warn();
          onChanged();
          showUndo('Split moved to Recently deleted', async () => {
            await restoreSplit(snapshots);
            onChanged();
          });
          return;
        }
        const snapshot = await deleteTransaction(tx.id);
        haptics.warn();
        onChanged();
        showUndo('Moved to Recently deleted', async () => {
          await restoreTransaction(snapshot);
          onChanged();
        });
      } catch (e) {
        showAlert('Couldn’t delete', errorMessage(e));
      } finally {
        setBusy(false);
      }
    });

  const confirmUndoLoan = (loanPaymentId: string) => {
    showAlert(
      'Undo this EMI payment?',
      'The instalment goes back to pending and the loan’s outstanding balance is restored. You can then re-enter it correctly.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Undo payment',
          style: 'destructive',
          onPress: () =>
            runAction(async () => {
              setBusy(true);
              try {
                await undoInstallmentPayment(loanPaymentId);
                onChanged();
              } catch (e) {
                showAlert('Couldn’t undo', errorMessage(e));
              } finally {
                setBusy(false);
              }
            }),
        },
      ]
    );
  };

  const confirmUndoPerson = () => {
    showAlert(
      'Undo this entry?',
      'This removes both the account entry and the Friends & family entry it created.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Undo entry',
          style: 'destructive',
          onPress: () =>
            runAction(async () => {
              setBusy(true);
              try {
                await undoPersonTransaction(tx.id);
                onChanged();
              } catch (e) {
                showAlert('Couldn’t undo', errorMessage(e));
              } finally {
                setBusy(false);
              }
            }),
        },
      ]
    );
  };

  // The entry card, contextual actions and details share one scrollable sheet.
  // Delete remains beside Edit, with inline confirmation and undo.
  const canEdit = link === null;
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
      onPress: logAgainToday,
    },
    canRepeat &&
      !tx.isRefund && {
        icon: 'repeat' as const,
        short: 'Schedule',
        label: 'Schedule it',
        sub: 'Yume logs it for you on a schedule',
        onPress: () => setRuleOpen(true),
      },
    (canEdit || link?.kind === 'refund-expected') &&
      tx.type === 'expense' &&
      !tx.isRefund && {
        icon: 'corner-down-left' as const,
        short: 'Refund',
        label: 'Refund options',
        sub: 'Record money received or track a refund expected later',
        onPress: () =>
          showAlert('Refund', 'Has the money arrived, or are you expecting it later?', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Received now',
              onPress: () => {
                if (link?.kind === 'refund-expected') {
                  setRefundRequest((current) => ({
                    sequence: (current?.sequence ?? 0) + 1,
                    transactionId: tx.id,
                    mode: 'receive',
                  }));
                  return;
                }
                onClose();
                pushOnce(
                  `/add-transaction?type=expense&refund=1&accountId=${tx.accountId}${cat ? `&categoryId=${cat.id}` : ''}` +
                    (tx.note ? `&note=${encodeURIComponent(tx.note)}` : '')
                );
              },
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
  const role = investRole(tx, investmentIdsOf(accounts));
  const kind = role
    ? role === 'invest'
      ? tx.ruleId
        ? 'SIP'
        : 'Invested'
      : role === 'withdraw'
        ? 'Withdrawn'
        : 'Moved'
    : transfer
      ? 'Transfer'
      : tx.isRefund
        ? 'Refund'
        : tx.type === 'income'
          ? 'Income'
          : 'Expense';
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
          canEdit ? (
            <View style={styles.detailFoot}>
              <PrimaryButton title="Edit" onPress={edit} disabled={busy} style={styles.detailEdit} />
              {/* Asks once in place ("Delete?"), then deletes with an undo. */}
              <Pressable
                onPress={() => {
                  if (!askDelete) {
                    haptics.tap();
                    setAskDelete(true);
                    return;
                  }
                  void confirmDelete();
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
            </View>
          ) : link?.kind === 'refund-received' ? (
            <PrimaryButton
              title={busy ? 'Undoing…' : 'Undo refund receipt'}
              variant="secondary"
              disabled={busy}
              onPress={() =>
                showAlert(
                  'Undo this refund receipt?',
                  'If recorded here, its refund entry is removed. If linked from an existing entry, that entry stays recorded and is unlinked.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Undo',
                      style: 'destructive',
                      onPress: () =>
                        void runAction(async () => {
                          setBusy(true);
                          try {
                            await undoRefundReceipt(link.receiptId);
                            emitTransactionsChanged();
                            onChanged();
                          } catch (e) {
                            showAlert('Couldn’t undo', errorMessage(e));
                          } finally {
                            setBusy(false);
                          }
                        }),
                    },
                  ]
                )
              }
            />
          ) : link?.kind === 'loan' ? (
            <PrimaryButton
              title={busy ? 'Undoing…' : 'Undo payment'}
              variant="secondary"
              onPress={() => confirmUndoLoan(link.loanPaymentId)}
              disabled={busy}
            />
          ) : link?.kind === 'person' ? (
            <PrimaryButton
              title={busy ? 'Undoing…' : 'Undo entry'}
              variant="secondary"
              onPress={confirmUndoPerson}
              disabled={busy}
            />
          ) : undefined
        }
      >
        <EntryHero
          hue={transfer ? secondary : (cat?.color ?? theme.colors.textMuted)}
          icon={role === 'invest' ? 'trending-up' : transfer ? 'swap-horizontal' : (cat?.icon ?? 'tag')}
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
          amountColor={
            tx.type === 'expense'
              ? theme.colors.expenseText
              : tx.type === 'income'
                ? theme.colors.incomeText
                : theme.colors.textPrimary
          }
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
            hideCreateAction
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
                style={withPressed([styles.quickBtn, wideActions && styles.quickBtnWide])}
                accessibilityRole="button"
                accessibilityLabel={a.label}
                accessibilityHint={a.sub}
              >
                <View style={styles.quickIcon}>
                  <Feather name={a.icon} size={15} color={theme.colors.ink} />
                </View>
                <Text style={styles.quickText}>{a.short}</Text>
              </Pressable>
            ))}
          </View>
        )}

        <>
          {!!tx.note && (
            <View style={[h.card, h.cardInSheet]}>
              <SettingsRow
                round
                icon="note-text-outline"
                iconBg={theme.colors.idGold}
                field
                label={tx.type === 'expense' || tx.isRefund ? 'Label' : 'Note'}
                sub={tx.note}
              />
            </View>
          )}

          {tx.splitId && splitParts && splitParts.length > 0 && (
            <View style={styles.splitCard}>
              <Text style={styles.splitCardTitle}>
                Part of a{' '}
                {formatMaskableMoney(
                  splitParts.reduce((s, p) => s + p.amountMinor, 0),
                  {
                    currency: account?.currency,
                    masked: hideAmounts && splitParts.some(sensitiveEntry),
                  }
                )}{' '}
                split
              </Text>
              {splitParts.map((p) => {
                const pc = categories.find((c) => c.id === p.categoryId);
                const mine = p.id === tx.id;
                return (
                  <View key={p.id} style={styles.splitPart}>
                    <Text style={[styles.splitPartName, mine && styles.splitPartMine]}>
                      {pc
                        ? categorySentence(pc.name, parentNameOf(p.categoryId, categoriesById))
                        : 'Uncategorised'}
                    </Text>
                    <Amount
                      currency={accounts.find((a) => a.id === p.accountId)?.currency}
                      minor={p.amountMinor}
                      exact
                      sensitive={sensitiveEntry(p)}
                      style={[styles.splitPartAmount, mine && styles.splitPartMine]}
                    />
                  </View>
                );
              })}
            </View>
          )}

          {link === undefined ? (
            <Text style={styles.hintText}>Checking…</Text>
          ) : link === null ? (
            linkFailed ? (
              <Text style={styles.hintText}>
                Couldn’t check whether this entry is tied to a loan or a person. You can still edit it.
              </Text>
            ) : null
          ) : link.kind === 'refund-expected' || link.kind === 'refund-received' ? (
            <Text style={styles.hintText}>
              Tracked refund. Manage the expectation or undo its receipt here before editing the linked entry.
            </Text>
          ) : link.kind === 'loan' ? (
            <Text style={styles.hintText}>
              A loan EMI payment can’t be edited directly. Undo it to put the instalment back to pending.
            </Text>
          ) : link.kind === 'person' ? (
            <Text style={styles.hintText}>
              A Friends & family entry can’t be edited directly. Undo it to remove it from their balance too.
            </Text>
          ) : (
            <Text style={styles.hintText}>
              This is a loan disbursement or prepayment. Editing isn’t supported yet.
            </Text>
          )}
        </>
      </ModalSheet>
      <RuleModal
        backLabel="Back to entry"
        visible={ruleOpen}
        editing={null}
        accounts={accounts}
        categories={categories}
        prefill={rulePrefill}
        onClose={() => setRuleOpen(false)}
        onSaved={() => {
          setRuleOpen(false);
          haptics.confirm();
          // The sheet closes back onto the same screen, so nothing refocuses to show the new payment.
          emitTransactionsChanged();
        }}
        onDeleted={() => setRuleOpen(false)}
      />
    </SheetFlow>
  );
}
