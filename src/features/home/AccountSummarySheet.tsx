import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { investRole, investmentIdsOf } from '@/lib/investment';
import { View, StyleSheet, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { getAccountFlow, listTransactions, AccountFlow } from '@/db/ledger';
import { Account, Category, Transaction } from '@/types';
import { theme } from '@/constants/theme';
import { AccountFigure } from './AccountFigure';
import { ModalSheet } from '@/components/ModalSheet';
import { SheetFlow } from '@/components/SheetFlow';
import { ErrorNotice } from '@/components/ErrorBanner';
import { Skeleton } from '@/components/Skeleton';
import { SCREEN, tile } from '@/components/screenStyles';
import { homeRow } from './homeRow';
import { ROW_ICON } from '@/components/rowMetrics';
import type { AccountShortfall } from '@/features/plan/accountShortfalls';
import { AccountShortfallNote } from '@/features/plan/ShortfallNotice';
import { AccountReservations } from '@/features/goals/AccountReservations';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SheetTabs } from '@/components/SheetTabs';
import { accountTypeLabel } from '@/lib/account';
import { correctionText } from '@/lib/correction';
import { formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { PeriodCursor, periodLabel, periodRange } from '@/lib/period';
import { TransactionDetailModal } from '@/features/transactions/TransactionDetailModal';
import { pushOnce } from '@/lib/pushOnce';
import { RecentTransactionRow } from './RecentTransactionRow';
import { parentNameOf } from '@/lib/categoryLabel';
import { withPressed } from '@/lib/pressed';
import { getCardCycle, AccountCardCycle } from '@/db/cardCycles';
import { AccountFlowPanel } from './AccountFlowPanel';
import { CardBill, CardUsageBar } from './CardPanels';
import { dayMonth } from '@/lib/dateLabels';
import { listValuations, Valuation } from '@/db/valuations';
import { listRecurringRules } from '@/db/recurring';
import { InvestmentPanel, NextSip } from '@/features/investments/InvestmentPanel';
import { UpdateValueSheet } from '@/features/investments/UpdateValueSheet';
import { toLocalIsoDate } from '@/lib/date';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Read-only peek at one account: balance, in/out bars (real vs own-account transfers), net, bill, entries.
 * Editing lives in AccountDetailModal. Hide-amounts masks a savings balance and its in/out too.
 */
export function AccountSummarySheet({
  shortfall,
  account: accountProp,
  cursor,
  accounts,
  historyAccounts = accounts,
  categories,
  onClose,
  onAdd,
  onEdit,
  onSeeAll,
  onPayBill,
  onAddCharge,
  onChanged,
  onInvest,
  onWithdraw,
  onAddSip,
}: {
  shortfall?: AccountShortfall;
  account: Account | null;
  cursor: PeriodCursor;
  accounts: Account[];
  /** Every account, archived ones too: an entry made with one still names it, and still hides a savings amount. */
  historyAccounts?: Account[];
  categories: Category[];
  onClose: () => void;
  /** "Add expense here" (or "Transfer from here" for a savings account). */
  onAdd: (account: Account) => void;
  onEdit: (account: Account) => void;
  /** Opens Activity filtered to this account, on the same period. */
  onSeeAll: (account: Account) => void;
  /** A credit card's "Pay bill": opens Add as a transfer into the card for what's left to pay. */
  onPayBill?: (account: Account, amountMinor: number) => void;
  /** A credit card's "Add a card charge": opens Add as an expense on the card, in Fees & Charges when it exists. */
  onAddCharge?: (account: Account, categoryId: string | null) => void;
  /** A value update was saved or deleted — the caller reloads its accounts. */
  onChanged?: () => void;
  /** An investment's "Invest": Add opened as a transfer into it. Without it the footer keeps its old action. */
  onInvest?: (account: Account) => void;
  onWithdraw?: (account: Account) => void;
  /** Opens the recurring-entry sheet for a SIP into this investment. */
  onAddSip?: (account: Account) => void;
}) {
  // Home reloads `accounts` after a value update; follow it so this sheet shows the new figures.
  const account = (accountProp && accounts.find((a) => a.id === accountProp.id)) || accountProp;
  const categoriesById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const investIds = useMemo(() => investmentIdsOf(historyAccounts), [historyAccounts]);
  const { hideAmounts } = usePrivacy();
  const tracked = !!account?.investment;
  const [tab, setTab] = useState<'value' | 'flow' | 'latest'>(tracked ? 'value' : 'flow');
  const [valueData, setValueData] = useState<{
    key: string;
    valuations: Valuation[] | null;
    nextSip: NextSip | null;
  } | null>(null);
  const [valueSheet, setValueSheet] = useState<{ valuation: Valuation | null } | null>(null);
  const [valuationRevision, setValuationRevision] = useState(0);
  // A Latest entry opened over the sheet; closing it comes back here.
  const [openEntry, setOpenEntry] = useState<Transaction | null>(null);
  const [entryRevision, setEntryRevision] = useState(0);
  const [entryData, setEntryData] = useState<{
    key: string;
    flow: AccountFlow;
    latest: Transaction[];
  } | null>(null);
  // A credit card's bill, when it has a statement day and a due day set.
  const [cycleData, setCycleData] = useState<{ account: Account; cycle: AccountCardCycle | null } | null>(
    null
  );
  // The figures (flow / latest / bill) couldn't be read — said as such rather than shown as an empty month.
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [cycleError, setCycleError] = useState(false);
  const loadSeq = useRef(0);
  const cycleSeq = useRef(0);
  const [cycleAttempt, setCycleAttempt] = useState(0);

  const accountId = account?.id;
  const valueKey = account?.investment ? `${account.investment.valuedAt}|${account.currentBalanceMinor}` : '';
  const { start, end } = periodRange(cursor);
  const entryKey = JSON.stringify([accountId, start, end]);
  const investmentKey = JSON.stringify([accountId, valueKey]);
  const flow = entryData?.key === entryKey ? entryData.flow : null;
  const latest = entryData?.key === entryKey ? entryData.latest : null;
  const valuations = valueData?.key === investmentKey ? valueData.valuations : null;
  const nextSip = valueData?.key === investmentKey ? valueData.nextSip : null;
  const cycle = cycleData?.account === account ? (cycleData?.cycle ?? null) : null;

  // A different account starts on its own first tab; stepping the period keeps the tab you're on.
  const [tabFor, setTabFor] = useState(accountId);
  if (tabFor !== accountId) {
    setTabFor(accountId);
    setTab(tracked ? 'value' : 'flow');
  }

  useEffect(() => {
    if (!accountId) return;
    const seq = ++loadSeq.current;
    setEntryData(null);
    setLoadError(false);
    Promise.all([getAccountFlow(accountId, { start, end }), listTransactions({ accountId, limit: 3 })])
      .then(([fl, tx]) => {
        if (seq !== loadSeq.current) return;
        setEntryData({ key: entryKey, flow: fl, latest: tx });
      })
      .catch(() => {
        if (seq === loadSeq.current) setLoadError(true);
      });
  }, [accountId, start, end, entryKey, attempt, entryRevision]);

  // The bill depends on the card's own statement and due days (and what was spent or paid since), not on the
  // period being browsed — so it reloads when those change, e.g. after the days are edited.
  useEffect(() => {
    if (!account) return;
    const seq = ++cycleSeq.current;
    setCycleError(false);
    getCardCycle(account)
      .then((cy) => {
        if (seq === cycleSeq.current) setCycleData({ account, cycle: cy });
      })
      .catch(() => {
        if (seq !== cycleSeq.current) return;
        setCycleData(null);
        setCycleError(true);
      });
  }, [account, cycleAttempt]);

  // `accounts` only names the source account of the next SIP, so it is read without re-running the load.
  const accountName = useEffectEvent((id: string) => accounts.find((a) => a.id === id)?.name);
  useEffect(() => {
    if (!accountId || !valueKey) {
      setValueData(null);
      return;
    }
    let cancelled = false;
    const today = toLocalIsoDate(new Date());
    Promise.all([listValuations(accountId), listRecurringRules().catch(() => [])])
      .then(([vals, rules]) => {
        if (cancelled) return;
        const next = rules
          .filter(
            (r) =>
              r.active &&
              r.type === 'transfer' &&
              r.toAccountId === accountId &&
              !(r.endDate && r.endDate < today)
          )
          .sort((a, b) => a.nextRunDate.localeCompare(b.nextRunDate))[0];
        setValueData({
          key: investmentKey,
          valuations: vals,
          nextSip: next
            ? {
                amountMinor: next.amountMinor,
                date: next.nextRunDate,
                fromName: accountName(next.accountId),
              }
            : null,
        });
      })
      .catch(() => {
        if (!cancelled) setValueData({ key: investmentKey, valuations: null, nextSip: null });
      });
    return () => {
      cancelled = true;
    };
  }, [accountId, valueKey, investmentKey, valuationRevision]);

  if (!account) return null;
  const inv = account.investment;

  const masked = hideAmounts && account.type === 'savings';
  const money = (minor: number) => formatMaskableMoney(minor, { currency: account.currency, masked });
  const retryEntries = () => setAttempt((n) => n + 1);
  const isSavings = account.type === 'savings';
  const nameOf = (id: string | null) => historyAccounts.find((a) => a.id === id)?.name;
  const unit = cursor.granularity === 'year' ? 'year' : 'month';
  // "this month" is only true of the current one; a past period is named (browsing October, it is not "this month").
  const when = cursor.offset === 0 ? `this ${unit}` : `during ${periodLabel(cursor)}`;
  const feesCategoryId =
    categories.find((c) => c.kind === 'expense' && !c.archived && c.name === 'Fees & Charges')?.id ?? null;
  const typeLabel = ((t) => t.charAt(0).toUpperCase() + t.slice(1))(accountTypeLabel(account));

  return (
    <SheetFlow key={account.id}>
      <ModalSheet
        flowPage
        size="expanded"
        title="Account details"
        visible={!(valueSheet && inv) && !openEntry}
        onClose={onClose}
        footer={
          <View style={styles.footerRow}>
            <PrimaryButton
              title="Edit account"
              variant="secondary"
              onPress={() => onEdit(account)}
              style={styles.footerBtn}
            />
            <PrimaryButton
              title={inv && onInvest ? 'Invest' : isSavings ? 'Transfer from here' : 'Add expense here'}
              onPress={() => (inv && onInvest ? onInvest(account) : onAdd(account))}
              style={styles.footerBtn}
            />
          </View>
        }
      >
        <AccountFigure
          name={account.name}
          kind={typeLabel}
          per={inv ? 'value' : 'balance'}
          figure={money(account.currentBalanceMinor)}
          owed={account.currentBalanceMinor <= -50 && !masked}
          meta={
            inv
              ? inv.valuedAt
                ? `Value · updated ${dayMonth(inv.valuedAt)}${
                    inv.lastValueMinor != null && account.currentBalanceMinor !== inv.lastValueMinor
                      ? `, ${account.currentBalanceMinor > inv.lastValueMinor ? 'plus' : 'minus'} ${money(Math.abs(account.currentBalanceMinor - inv.lastValueMinor))} since`
                      : ''
                  }`
                : 'Value · not updated yet'
              : correctionText(account, masked)
          }
        />
        <CardUsageBar account={account} money={money} />
        {!hideAmounts && shortfall?.accountId === account.id && (
          <AccountShortfallNote gap={shortfall} onClose={onClose} />
        )}
        <AccountReservations
          account={account}
          onNavigate={(go) => {
            onClose();
            go();
          }}
        />
        <SheetTabs
          options={[
            ...(inv ? [{ label: 'Value', value: 'value' as const }] : []),
            { label: periodLabel(cursor), value: 'flow' as const },
            { label: 'Latest', value: 'latest' as const },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'value' && inv && (
          <InvestmentPanel
            account={account}
            valuations={valuations}
            onRetryHistory={
              valueData?.key === investmentKey && valueData.valuations === null
                ? () => setValuationRevision((revision) => revision + 1)
                : undefined
            }
            nextSip={nextSip}
            masked={masked}
            onUpdate={() => setValueSheet({ valuation: null })}
            onEdit={(v) => setValueSheet({ valuation: v })}
            onWithdraw={onWithdraw ? () => onWithdraw(account) : undefined}
            onAddSip={onAddSip ? () => onAddSip(account) : undefined}
          />
        )}

        {tab === 'flow' && account.type === 'credit_card' && (
          <CardBill
            account={account}
            cycle={cycle}
            failed={cycleError}
            onRetry={() => setCycleAttempt((n) => n + 1)}
            money={money}
            feesCategoryId={feesCategoryId}
            onPayBill={onPayBill}
            onAddCharge={onAddCharge}
          />
        )}

        {tab === 'flow' && loadError && (
          <LoadFailed text="Couldn’t load this account’s figures" onRetry={retryEntries} />
        )}

        {tab === 'flow' && !loadError && (
          <AccountFlowPanel
            flow={flow}
            when={when}
            money={money}
            // A card's bill, or only its "Add a card charge" button, sits above.
            gapAbove={account.type === 'credit_card' && (cycle != null || cycleError || onAddCharge != null)}
          />
        )}

        {tab === 'latest' && loadError && (
          <LoadFailed text="Couldn’t load this account’s entries" onRetry={retryEntries} />
        )}
        {tab === 'latest' &&
          !loadError &&
          (latest === null ? (
            <LatestSkeleton />
          ) : latest.length === 0 ? (
            <Text style={styles.empty}>No entries yet.</Text>
          ) : (
            <View style={styles.latest}>
              {latest.map((tx, i) => (
                <RecentTransactionRow
                  key={tx.id}
                  tx={tx}
                  currency={account.currency}
                  category={categories.find((c) => c.id === tx.categoryId)}
                  parentName={parentNameOf(tx.categoryId, categoriesById)}
                  accountName={nameOf(tx.accountId)}
                  toAccountName={nameOf(tx.toAccountId)}
                  savingsTransfer={
                    tx.type === 'transfer' &&
                    [tx.accountId, tx.toAccountId].some(
                      (id) => historyAccounts.find((a) => a.id === id)?.type === 'savings'
                    )
                  }
                  investRole={investRole(tx, investIds)}
                  divider={i > 0}
                  onPress={() => setOpenEntry(tx)}
                />
              ))}
            </View>
          ))}
        {tab === 'latest' && latest !== null && latest.length > 0 && (
          <Pressable
            onPress={() => onSeeAll(account)}
            style={withPressed(styles.seeAll)}
            accessibilityRole="button"
            accessibilityLabel={`See everything in ${account.name} in Activity`}
          >
            <Text style={styles.seeAllText}>See all in Activity</Text>
            <Feather name="chevron-right" size={14} color={theme.colors.link} />
          </Pressable>
        )}
      </ModalSheet>
      {openEntry && (
        <TransactionDetailModal
          tx={openEntry}
          accounts={historyAccounts}
          categories={categories}
          onClose={() => setOpenEntry(null)}
          onEdit={(tx) => {
            setOpenEntry(null);
            onClose();
            pushOnce({ pathname: '/add-transaction', params: { id: tx.id } });
          }}
          onChanged={() => {
            setOpenEntry(null);
            setEntryRevision((revision) => revision + 1);
            onChanged?.();
          }}
        />
      )}
      {valueSheet && inv && (
        <UpdateValueSheet
          backLabel="Back to account"
          visible
          account={account}
          valuation={valueSheet.valuation}
          onClose={() => setValueSheet(null)}
          onSaved={() => {
            setValueSheet(null);
            // Editing an older valuation may leave the account's current value and date unchanged.
            setValuationRevision((revision) => revision + 1);
            onChanged?.();
          }}
          onDeleted={() => {
            setValueSheet(null);
            onChanged?.();
            onClose();
          }}
        />
      )}
    </SheetFlow>
  );
}

function LoadFailed({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <View style={styles.failed}>
      <ErrorNotice title={text} onRetry={onRetry} titleRole="alert" />
    </View>
  );
}

/** The entries' rows while they are read. */
function LatestSkeleton() {
  return (
    <View style={styles.latest}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[homeRow.row, styles.latestLoading]}>
          <Skeleton width={ROW_ICON} height={ROW_ICON} circle />
          <View style={[homeRow.copy, styles.latestLines]}>
            <Skeleton width={130} height={13} radius={4} />
            <Skeleton width={80} height={10} radius={4} />
          </View>
          <Skeleton width={64} height={13} radius={4} />
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    footerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    footerBtn: { flexGrow: 1, flexBasis: 140 },
    latest: { ...tile(), marginTop: 10 },
    latestLoading: { minHeight: SCREEN.rowMinHeight },
    latestLines: { gap: 6 },
    empty: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted, marginTop: 8 },
    failed: { marginTop: 12 },
    seeAll: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      marginTop: 8,
      paddingVertical: 8,
    },
    seeAllText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
  })
);
