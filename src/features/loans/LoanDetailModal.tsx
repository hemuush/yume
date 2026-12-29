import type { McIconName } from '@/components/iconName';
import { loanIcon } from './loanIdentity';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { SheetFlow } from '@/components/SheetFlow';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { LoadingRows } from '@/components/ListSkeleton';
import { useFocusEffect } from 'expo-router';
import {
  getLoanSchedule,
  getLoanById,
  deleteLoan,
  restoreLoan,
  getLoanRateHistory,
  getLastLoanChange,
  undoLoanChange,
  undoLoanCorrection,
  payDueInstallments,
  undoInstallmentPayments,
  LATE_FEE_CATEGORY,
  LastLoanChange,
  LoanRateChange,
} from '@/db/loans';
import { listAccounts, listCategories } from '@/db/ledger';
import { formatMoney } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { useUndoToast } from '@/components/UndoToast';
import { haptics } from '@/lib/haptics';
import { Loan, LoanPayment, Account, Category } from '@/types';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ModalSheet, SheetFooter } from '@/components/ModalSheet';
import { SheetTabs } from '@/components/SheetTabs';
import { ActionList, ActionSheetItem } from '@/components/ActionSheet';
import { theme, modalFooterStyles as f } from '@/constants/theme';
import { toLocalIsoDate } from '@/lib/date';
import { styles } from './loans.styles';
import { AssetModal } from './AssetModal';
import { EditLoanModal } from './EditLoanModal';
import { SheetLink } from '@/components/SheetActions';
import { dayMonthYear } from '@/lib/dateLabels';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { AccountModal } from './AccountModal';
import { AddAccountModal } from '@/features/profile/AddAccountModal';
import { RateChangeModal } from './RateChangeModal';
import { PrepayModal } from './PrepayModal';
import { spendableAccountsOf, defaultCurrencyAccountsOf } from '@/lib/account';
import { PayInstallmentSheet } from './PayInstallmentSheet';
import { LoanSchedule } from './LoanSchedule';
import { LoanOverview } from './LoanOverview';
import { RateHistory } from './RateHistory';
import { LoanHero } from './LoanHero';
import {
  isOverdueInstallment,
  isUnpaidInstallment,
  nextUnpaidInstallment,
  pastDueBefore,
  recordAllTitle,
  recordFirstMessage,
} from './installmentStatus';
import { loanPayoff, payoffMonth } from '@/lib/loanPayoff';
import { errorMessage } from '@/lib/errorMessage';
import { showAlert } from '@/components/AppDialog';

type LoanDetailProps = {
  loan: Loan;
  onClose: () => void;
  /** May be async: the sheet waits for it before it finishes. */
  onChanged: () => void | Promise<void>;
  startWithPay?: boolean;
  hue?: string;
};

/** A different loan owns a fresh sheet session, including its pending requests and child forms. */
export function LoanDetailModal(props: LoanDetailProps) {
  return (
    <SheetFlow key={props.loan.id}>
      <LoanDetailContent {...props} />
    </SheetFlow>
  );
}

function LoanDetailContent({ loan, onClose, onChanged, startWithPay = false, hue }: LoanDetailProps) {
  const { show: showUndo } = useUndoToast();
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const [liveLoan, setLiveLoan] = useState<Loan>(loan);
  const [schedule, setSchedule] = useState<LoanPayment[]>([]);
  const [loadedLoanId, setLoadedLoanId] = useState<string | null>(null);
  const detailsLoaded = loadedLoanId === loan.id;
  const [rateHistory, setRateHistory] = useState<LoanRateChange[]>([]);
  const [lastChange, setLastChange] = useState<LastLoanChange | null>(null);
  const [correctVisible, setCorrectVisible] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [payRequested, setPayRequested] = useState(startWithPay);
  const [payment, setPayment] = useState<{
    installment: LoanPayment;
    account: Account;
    categoryId: string;
    linkedAccountMissing: boolean;
  } | null>(null);
  const [prepayVisible, setPrepayVisible] = useState(false);
  const [rateChangeVisible, setRateChangeVisible] = useState(false);
  const [assetModalVisible, setAssetModalVisible] = useState(false);
  const [accountModalVisible, setAccountModalVisible] = useState(false);
  const [addAccountVisible, setAddAccountVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [moreActionsVisible, setMoreActionsVisible] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<'overview' | 'schedule'>('overview');

  // Re-fetches the loan row, not just derived props: payments/prepayments change outstandingPrincipalMinor
  // and status, and the `loan` prop is a snapshot from open, so using it would show stale figures.
  // Each load takes a ticket; only the latest one may write state, and unmounting voids every ticket, so a
  // slow earlier fetch can't overwrite fresher figures (or set state after close).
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
      const [freshLoan, sched, history, accs, cats, change] = await Promise.all([
        getLoanById(loan.id),
        getLoanSchedule(loan.id),
        loan.rateType === 'floating' ? getLoanRateHistory(loan.id) : Promise.resolve([]),
        listAccounts(),
        listCategories(),
        getLastLoanChange(loan.id),
      ]);
      if (ticket !== loadTicket.current) return;
      if (freshLoan) setLiveLoan(freshLoan);
      setSchedule(sched);
      setLoadedLoanId(loan.id);
      setRateHistory(history);
      setLastChange(change);
      // EMIs and prepayments are spending or income, which a savings account can't take.
      setAccounts(defaultCurrencyAccountsOf(spendableAccountsOf(accs)));
      // Borrowed-loan repayment is an expense, a lent-loan repayment received is income: only categories of
      // that kind are valid, never a cross-kind fallback (it could tag income with an expense category).
      const wantKind = (freshLoan?.direction ?? loan.direction) === 'borrowed' ? 'expense' : 'income';
      setCategories(cats.filter((c) => c.kind === wantKind));
      setLoadError(null);
    } catch (e) {
      if (ticket !== loadTicket.current) return;
      // Guarded: a transient failure would leave accounts/categories empty and Pay/Prepay looking permanently
      // greyed out (disabled={!defaultAccount || !emiCategory}) with no hint why.
      setLoadError(errorMessage(e));
    }
  }, [loan.id, loan.direction, loan.rateType]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  // The first unpaid EMI, including one already past due (the database keeps those 'pending').
  const nextInstallment = nextUnpaidInstallment(schedule);
  // When it's paid off and what it still costs — from the schedule, so a prepayment or rate change shows at
  // once.
  const payoff = useMemo(
    () => loanPayoff(schedule, liveLoan.outstandingPrincipalMinor),
    [schedule, liveLoan.outstandingPrincipalMinor]
  );
  // Tells an on-time/late payment from paying an EMI before its due date: otherwise "Pay" accepted both,
  // silently marking an installment paid weeks early; "Prepay" is for extra principal, not an early EMI.
  const todayIso = toLocalIsoDate(new Date());
  const nextOverdue = !!nextInstallment && isOverdueInstallment(nextInstallment, todayIso);
  const isPayingEarly = !!nextInstallment && nextInstallment.dueDate > todayIso;
  // Only the built-in category for this direction (Loan EMI / Loan Repayment): never an arbitrary first one,
  // which would silently misfile the payment. If it's somehow missing, Pay stays off and the hint says why.
  const emiCategoryName = liveLoan.direction === 'borrowed' ? 'Loan EMI' : 'Loan Repayment';
  const emiCategory =
    categories.find((c) => c.name === emiCategoryName && c.isSystem) ??
    categories.find((c) => c.name === emiCategoryName) ??
    null;
  // The list holds categories of the loan's own kind, so a loan you gave has none here: a late fee is yours to pay.
  const feeCategoryId = categories.find((c) => c.name === LATE_FEE_CATEGORY && c.isSystem)?.id ?? null;
  // If the loan's linked account was deleted, this falls back to the first account in the list;
  // `linkedAccountMissing` below surfaces that instead of debiting the wrong account silently.
  const linkedAccountMissing =
    !!liveLoan.linkedAccountId && !accounts.some((a) => a.id === liveLoan.linkedAccountId);
  const defaultAccount = liveLoan.linkedAccountId
    ? (accounts.find((a) => a.id === liveLoan.linkedAccountId) ?? accounts[0])
    : accounts[0];

  const openPay = useCallback(() => {
    const installment = nextUnpaidInstallment(schedule);
    if (liveLoan.status === 'closed' || !installment || !defaultAccount || !emiCategory) return;
    // The parent refreshes after a save. Keep this EMI/account stable until its confirmation closes.
    setPayment({
      installment,
      account: defaultAccount,
      categoryId: emiCategory.id,
      linkedAccountMissing,
    });
  }, [liveLoan.status, schedule, defaultAccount, emiCategory, linkedAccountMissing]);
  // The sheet can already be open when its pay page is asked for (a payment link to the same loan).
  useEffect(() => {
    if (startWithPay) setPayRequested(true);
  }, [startWithPay]);
  useEffect(() => {
    if (!payRequested || !detailsLoaded) return;
    setPayRequested(false);
    openPay();
  }, [payRequested, detailsLoaded, openPay]);

  // Built whole rather than pushed in place: its press reloads the loan, which reads a ref.
  const undoChangeItem: ActionSheetItem[] = lastChange
    ? [
        {
          key: 'undo-change',
          label:
            lastChange.kind === 'correction'
              ? 'Undo last edit of EMI or balance'
              : lastChange.amountMinor != null
                ? `Undo ${formatMoney(lastChange.amountMinor)} prepayment`
                : 'Undo last prepayment',
          icon: 'rotate-ccw',
          onPress: () => confirmUndoChange(lastChange),
        },
      ]
    : [];

  // Pay is the one frequent action so it stays visible; Prepay/Update rate/Delete are rare, behind "⋯"
  // (shared action list) so a 240-month loan's detail screen looks as simple as a 6-month one.
  const moreActionItems: ActionSheetItem[] = [];
  // Offered only when it can open: it needs an account to pay from and the EMI category, like Pay.
  if (liveLoan.status !== 'closed' && nextInstallment && defaultAccount && emiCategory) {
    moreActionItems.push({
      key: 'prepay',
      // A loan you lent is prepaid by the borrower: you record it.
      label: liveLoan.direction === 'lent' ? 'Record a prepayment' : 'Make a prepayment',
      icon: 'trending-up',
      onPress: () => {
        const missing = pastDueBefore(schedule, todayIso, todayIso);
        if (!missing.length) return setPrepayVisible(true);
        showAlert('Record past EMIs first', recordFirstMessage(missing, 'A prepayment'), [
          { text: 'Not now', style: 'cancel' },
          missing.length > 1
            ? {
                text: recordAllTitle(missing.length, liveLoan.direction === 'lent'),
                onPress: () => confirmPayDue(missing),
              }
            : { text: 'Record EMI', onPress: openPay },
        ]);
      },
    });
  }
  if (liveLoan.status !== 'closed' && nextInstallment && liveLoan.rateType === 'floating') {
    moreActionItems.push({
      key: 'rate',
      label: 'Update interest rate',
      icon: 'percent',
      onPress: () => setRateChangeVisible(true),
    });
  }
  if (detailsLoaded) {
    moreActionItems.push({
      key: 'correct',
      label: liveLoan.status === 'closed' ? 'Edit name' : 'Edit name, EMI or balance',
      icon: 'edit-2',
      onPress: () => setCorrectVisible(true),
    });
  }
  const deleteItem: ActionSheetItem = {
    key: 'delete',
    label: 'Delete loan',
    icon: 'trash-2',
    destructive: true,
    // A wrapped call, not a direct reference: `confirmDelete` is declared later in this render, so
    // referencing it directly would be a temporal-dead-zone error; by click time it is defined either way.
    onPress: () => confirmDelete(),
  };

  /** Prepayments and edits of the figures come off one at a time, the latest first. */
  const confirmUndoChange = (change: LastLoanChange) => {
    if (change.blockedReason) {
      showAlert('Can’t undo it now', change.blockedReason);
      return;
    }
    showAlert(
      change.kind === 'correction' ? 'Undo this edit?' : 'Undo this prepayment?',
      change.kind === 'correction'
        ? `The EMI, the balance and the unpaid EMIs go back to what they were before ${dayMonthYear(change.date)}.`
        : `The prepayment of ${dayMonthYear(change.date)} is removed from the account, with any charge, and the loan goes back to what it was.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Undo',
          style: 'destructive',
          onPress: () =>
            void runAction(async () => {
              setBusy(true);
              try {
                await undoLoanChange(liveLoan.id, change.id);
                haptics.warn();
                emitTransactionsChanged();
              } catch (e) {
                showAlert('Couldn’t undo', errorMessage(e));
                return;
              } finally {
                setBusy(false);
              }
              await load();
              await onChanged();
            }),
        },
      ]
    );
  };

  const dueInstallments = schedule.filter((p) => isUnpaidInstallment(p) && p.dueDate <= todayIso);
  /** Catches up on EMIs that left the account while nobody was recording them, each on its own due date. */
  const confirmPayDue = (due: LoanPayment[]) => {
    if (!defaultAccount || !emiCategory) return;
    const lent = liveLoan.direction === 'lent';
    const total = due.reduce((sum, p) => sum + p.emiAmountMinor, 0);
    const n = due.length;
    showAlert(
      lent ? `Record ${n} EMIs received?` : `Mark ${n} EMIs paid?`,
      `${formatMoney(total)} in all ${lent ? 'into' : 'from'} ${defaultAccount.name}, each on its due date, ${dayMonthYear(due[0].dueDate)} to ${dayMonthYear(due[n - 1].dueDate)}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: lent ? 'Record all' : 'Mark all paid',
          onPress: () =>
            void runAction(async () => {
              setBusy(true);
              let ids: string[];
              try {
                ids = await payDueInstallments(liveLoan.id, {
                  accountId: defaultAccount.id,
                  categoryId: emiCategory.id,
                  // Up to the last of these, so one after a new rate's date is left for the new rate.
                  today: due[n - 1].dueDate,
                });
              } catch (e) {
                showAlert('Couldn’t record them', errorMessage(e));
                return;
              } finally {
                setBusy(false);
              }
              haptics.confirm();
              emitTransactionsChanged();
              // Offered before the reload: paying the last EMI can take this sheet away with it.
              showUndo(
                lent ? `Recorded ${ids.length} EMIs received` : `Marked ${ids.length} EMIs paid`,
                async () => {
                  await undoInstallmentPayments(ids);
                  await load();
                  await onChanged();
                }
              );
              await load();
              await onChanged();
            }),
        },
      ]
    );
  };

  const runDelete = () =>
    runAction(async () => {
      setBusy(true);
      try {
        const snapshot = await deleteLoan(liveLoan.id);
        haptics.warn();
        void onChanged();
        onClose();
        showUndo(`Deleted “${liveLoan.counterparty}”`, async () => {
          await restoreLoan(snapshot);
          await onChanged();
        });
      } catch (e) {
        showAlert('Couldn’t delete loan', errorMessage(e));
      } finally {
        setBusy(false);
      }
    });

  // Deleting a loan cascades (schedule, rate-change history, disbursement/fee transactions), so unlike a
  // single transaction or account it always confirms before the instant-delete + undo toast.
  const confirmDelete = () => {
    showAlert(
      `Delete “${liveLoan.counterparty}”?`,
      'This also removes its payment schedule and any entries it recorded. You can undo this right after.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => runDelete() },
      ]
    );
  };

  const pendingInstallments = schedule.filter(isUnpaidInstallment);
  const paidCount = schedule.filter((p) => p.status === 'paid').length;

  // The loan as a card (coral for money you owe, mint for money lent), then two pages: where it stands, and
  // its schedule. Pay is the footer's one button; Prepay, Update rate and Delete stay behind ⋯.
  const canPay = liveLoan.status !== 'closed' && !!nextInstallment;
  const incompleteSchedule =
    detailsLoaded &&
    liveLoan.status !== 'closed' &&
    liveLoan.outstandingPrincipalMinor > 0 &&
    !payoff.lastDueDate;
  return (
    <>
      <ModalSheet
        flowPage
        // The schedule is a long list and the action list a short one: neither should set the height that the
        // pay, prepay and edit pages open at (they would open mostly empty).
        flowHeight={moreActionsVisible || tab === 'schedule' ? 'own' : 'shared'}
        size="expanded"
        dismissible={!busy}
        visible={
          !(
            payment ||
            (prepayVisible && defaultAccount && emiCategory) ||
            rateChangeVisible ||
            assetModalVisible ||
            correctVisible ||
            accountModalVisible ||
            addAccountVisible
          )
        }
        title={moreActionsVisible ? 'Loan actions' : 'Loan details'}
        onClose={moreActionsVisible ? () => setMoreActionsVisible(false) : onClose}
        footer={
          moreActionsVisible ? (
            <PrimaryButton
              title="Back to loan"
              variant="secondary"
              onPress={() => setMoreActionsVisible(false)}
            />
          ) : (
            <SheetFooter
              onMore={() => setMoreActionsVisible(true)}
              moreLabel="More loan actions"
              disabled={busy}
            >
              {canPay && (
                <PrimaryButton
                  title={`${liveLoan.direction === 'lent' ? 'Receive' : 'Record'} EMI ${nextInstallment.installmentNumber} · ${formatMoney(nextInstallment.emiAmountMinor)}${isPayingEarly ? ' · early' : ''}`}
                  onPress={openPay}
                  disabled={busy || !defaultAccount || !emiCategory}
                  style={f.footerBtn}
                />
              )}
            </SheetFooter>
          )
        }
      >
        {moreActionsVisible ? (
          <ActionList
            items={[...moreActionItems, ...undoChangeItem, deleteItem]}
            onClose={() => setMoreActionsVisible(false)}
          />
        ) : (
          <>
            {loadError && (
              <View style={styles.loadError}>
                <Text style={styles.errorText}>Couldn’t load the latest details: {loadError}</Text>
                <PrimaryButton title="Retry" compact variant="secondary" onPress={() => void load()} />
              </View>
            )}

            <LoanHero
              hue={
                hue ?? (liveLoan.direction === 'borrowed' ? theme.colors.idCoralDeep : theme.colors.secondary)
              }
              icon={loanIcon(liveLoan) as McIconName}
              title={liveLoan.counterparty}
              kicker={`${(liveLoan.interestRateAnnualBp / 100).toFixed(2)}% · ${
                liveLoan.rateType === 'floating' ? 'floating' : 'fixed'
              }${liveLoan.status === 'active' ? '' : ` · ${liveLoan.status}`}${
                // A closed loan has no Next EMI to show what it was.
                detailsLoaded && !nextInstallment && !incompleteSchedule
                  ? ` · EMI ${formatMoney(liveLoan.emiAmountMinor)} a month`
                  : ''
              }`}
              outstanding={formatMoney(roundedMinor(liveLoan.outstandingPrincipalMinor))}
              fraction={schedule.length ? paidCount / schedule.length : 0}
              paid={
                !detailsLoaded
                  ? { message: loadError ? 'Unavailable' : 'Loading…' }
                  : schedule.length > 0
                    ? { figure: `${paidCount} of ${schedule.length}` }
                    : { message: 'No schedule yet' }
              }
              ends={
                payoff.lastDueDate
                  ? `${liveLoan.direction === 'borrowed' ? 'Debt-free' : 'Paid back'} ${payoffMonth(payoff.lastDueDate)}`
                  : undefined
              }
            />
            <SheetTabs
              options={[
                { label: 'Overview', value: 'overview' },
                { label: 'Schedule', value: 'schedule' },
              ]}
              value={tab}
              onChange={setTab}
            />

            {tab === 'overview' && dueInstallments.length > 1 && defaultAccount && emiCategory && (
              <SheetLink
                danger={false}
                disabled={busy}
                label={
                  liveLoan.direction === 'lent'
                    ? `Record all ${dueInstallments.length} due EMIs, on their due dates`
                    : `Mark all ${dueInstallments.length} due EMIs paid, on their due dates`
                }
                onPress={() => confirmPayDue(dueInstallments)}
              />
            )}
            {tab === 'overview' ? (
              <LoanOverview
                loan={liveLoan}
                next={nextInstallment}
                overdue={nextOverdue}
                payoff={payoff}
                incompleteSchedule={incompleteSchedule}
                state={detailsLoaded ? 'ready' : loadError ? 'failed' : 'loading'}
                accountName={defaultAccount?.name}
                missingCategory={emiCategory ? null : emiCategoryName}
                linkedAccountMissing={linkedAccountMissing}
                onAccount={() => setAccountModalVisible(true)}
                onAddAccount={() => setAddAccountVisible(true)}
                onAsset={() => setAssetModalVisible(true)}
              />
            ) : (
              <>
                <RateHistory changes={rateHistory} />
                {detailsLoaded ? (
                  <LoanSchedule schedule={schedule} direction={liveLoan.direction} />
                ) : loadError ? (
                  <Text style={styles.hintText}>Couldn’t load the schedule.</Text>
                ) : (
                  <LoadingRows label="Loading schedule" rows={4} />
                )}
              </>
            )}
          </>
        )}
      </ModalSheet>

      {payment && (
        <PayInstallmentSheet
          backLabel="Back to loan"
          installment={payment.installment}
          direction={liveLoan.direction}
          account={payment.account}
          accounts={accounts}
          categoryId={payment.categoryId}
          feeCategoryId={feeCategoryId}
          linkedAccountMissing={payment.linkedAccountMissing}
          onClose={() => setPayment(null)}
          onPaid={async () => {
            await load();
            await onChanged();
          }}
        />
      )}

      {prepayVisible && defaultAccount && emiCategory && (
        <PrepayModal
          backLabel="Back to loan"
          loan={liveLoan}
          account={defaultAccount}
          categoryId={emiCategory.id}
          onClose={() => setPrepayVisible(false)}
          onDone={async () => {
            setPrepayVisible(false);
            emitTransactionsChanged();
            await load();
            await onChanged();
          }}
        />
      )}

      {rateChangeVisible && (
        <RateChangeModal
          backLabel="Back to loan"
          loan={liveLoan}
          remainingMonths={pendingInstallments.length}
          unpaid={pendingInstallments}
          {...(!defaultAccount
            ? {
                onAddAccount: () => {
                  setRateChangeVisible(false);
                  setAddAccountVisible(true);
                },
              }
            : emiCategory && {
                onRecordEmi: () => {
                  setRateChangeVisible(false);
                  openPay();
                },
                onRecordAll: confirmPayDue,
              })}
          onClose={() => setRateChangeVisible(false)}
          onDone={async () => {
            setRateChangeVisible(false);
            await load();
            await onChanged();
          }}
        />
      )}

      {correctVisible && (
        <EditLoanModal
          backLabel="Back to loan"
          loan={liveLoan}
          dueCount={dueInstallments.length}
          onClose={() => setCorrectVisible(false)}
          onDone={async (edit) => {
            setCorrectVisible(false);
            setMoreActionsVisible(false);
            haptics.confirm();
            emitTransactionsChanged();
            showUndo('Loan updated', async () => {
              await undoLoanCorrection(edit);
              await load();
              await onChanged();
            });
            await load();
            await onChanged();
          }}
        />
      )}

      {assetModalVisible && (
        <AssetModal
          backLabel="Back to loan"
          loan={liveLoan}
          onClose={() => setAssetModalVisible(false)}
          onDone={async () => {
            setAssetModalVisible(false);
            await load();
            await onChanged();
          }}
        />
      )}

      {addAccountVisible && (
        <AddAccountModal
          visible
          onClose={() => setAddAccountVisible(false)}
          onCreated={() => {
            setAddAccountVisible(false);
            void load();
          }}
        />
      )}

      {accountModalVisible && (
        <AccountModal
          backLabel="Back to loan"
          accounts={accounts}
          currentAccountId={defaultAccount?.id ?? null}
          direction={liveLoan.direction}
          onClose={() => setAccountModalVisible(false)}
          onDone={async () => {
            setAccountModalVisible(false);
            await load();
            await onChanged();
          }}
          loanId={liveLoan.id}
        />
      )}
    </>
  );
}
