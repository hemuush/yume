import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Collapsible } from '@/components/Collapsible';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SettingsRow } from '@/components/SettingsRow';
import { Text } from '@/components/Text';
import { screenStyles as h } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { dayMonthYear, weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { haptics } from '@/lib/haptics';
import { balanceLinePath, type loanPayoff } from '@/lib/loanPayoff';
import { formatMoney, formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { FigureFacts } from '@/features/shared/FigureFacts';
import type { Loan, LoanPayment } from '@/types';
import { styles } from './loans.styles';

/** The payoff line's drawing box (it stretches to the card's width). */
const LINE_WIDTH = 300;
const LINE_HEIGHT = 40;

/** Where a loan stands: the next EMI, what was borrowed, the interest to come, the forecast, its account and its asset. */
export function LoanOverview({
  loan,
  next,
  overdue,
  payoff,
  incompleteSchedule,
  state,
  accountName,
  missingCategory,
  linkedAccountMissing,
  onAccount,
  onAddAccount,
  onAsset,
}: {
  loan: Loan;
  /** The first unpaid EMI. */
  next: LoanPayment | null | undefined;
  overdue: boolean;
  payoff: ReturnType<typeof loanPayoff>;
  /** Money is still owed, but the schedule doesn't end at zero. */
  incompleteSchedule: boolean;
  /** Whether the schedule and accounts have arrived. */
  state: 'loading' | 'failed' | 'ready';
  /** The account its EMIs go through; undefined when there is none to use. */
  accountName: string | undefined;
  /** The built-in category payments are recorded under, when it is gone. */
  missingCategory: string | null;
  linkedAccountMissing: boolean;
  onAccount: () => void;
  onAddAccount: () => void;
  onAsset: () => void;
}) {
  const borrowed = loan.direction === 'borrowed';
  const [forecastOpen, setForecastOpen] = useState(false);
  const [forecastWarm, setForecastWarm] = useState(false);
  const open = loan.status !== 'closed';
  const pending = state === 'loading' ? 'Loading…' : state === 'failed' ? 'Unavailable' : null;
  // Rounded as shown, and equity worked out from those figures, so it always equals the value minus the balance.
  const outstanding = roundedMinor(loan.outstandingPrincipalMinor);
  const assetValue = roundedMinor(loan.assetValueMinor ?? 0);
  const equity = assetValue - outstanding;
  const endYear = payoff.lastDueDate?.slice(0, 4);
  return (
    <>
      <FigureFacts
        style={styles.facts}
        facts={[
          {
            label: 'Next EMI',
            value:
              pending ??
              (next
                ? formatMoney(next.emiAmountMinor)
                : incompleteSchedule
                  ? 'Schedule unavailable'
                  : 'None left'),
            sub: next ? `${weekdayDayMonthMaybeYear(next.dueDate)}${overdue ? ' · overdue' : ''}` : undefined,
            subTone: overdue ? 'late' : undefined,
          },
          {
            label: borrowed ? 'Borrowed' : 'Lent',
            value: formatMoney(loan.principalMinor),
            sub: `Since ${dayMonthYear(loan.startDate)}`,
          },
          {
            label: borrowed ? 'Interest to pay' : 'Interest to come',
            value: pending ?? (incompleteSchedule ? 'Unavailable' : formatMoney(payoff.interestLeftMinor)),
          },
        ]}
      />
      {incompleteSchedule && (
        <Text style={styles.hintText}>
          The remaining EMIs don’t clear this loan. The outstanding balance is still owed.
        </Text>
      )}
      <View style={[h.card, h.cardInSheet]}>
        {endYear && (
          <>
            <SettingsRow
              icon="chart-line-variant"
              label="Balance forecast"
              sub={`To zero in ${endYear}`}
              expanded={forecastOpen}
              onPressIn={() => setForecastWarm(true)}
              onPress={() => {
                haptics.tap();
                setForecastOpen((v) => !v);
              }}
            />
            <Collapsible open={forecastOpen} warm={forecastWarm} estimate={80}>
              {() => (
                <View style={styles.forecast}>
                  <Svg
                    width="100%"
                    height={LINE_HEIGHT}
                    viewBox={`0 0 ${LINE_WIDTH} ${LINE_HEIGHT}`}
                    preserveAspectRatio="none"
                  >
                    <Path
                      d={balanceLinePath(payoff.balances, LINE_WIDTH, LINE_HEIGHT - 4)}
                      stroke={theme.colors.data}
                      strokeWidth={3}
                      fill="none"
                      strokeLinecap="round"
                    />
                  </Svg>
                  <View style={styles.payoffAxis}>
                    <Text style={styles.rowSub}>Now · {formatMoney(outstanding)}</Text>
                    <Text style={styles.rowSub}>{endYear}</Text>
                  </View>
                </View>
              )}
            </Collapsible>
          </>
        )}
        <SettingsRow
          divider={!!endYear}
          icon="bank"
          label={borrowed ? 'EMI account' : 'Receiving account'}
          sub={pending ?? accountName ?? 'Add an account first'}
          // With no account to pick from, the picker would open empty.
          onPress={pending ? undefined : accountName ? onAccount : onAddAccount}
        />
        {borrowed && (
          <SettingsRow
            icon="home-outline"
            label={loan.assetLabel || 'What it paid for'}
            sub={
              loan.assetValueMinor
                ? `Worth ${formatMoney(assetValue)} · ${formatMoneyDisplay(equity)} equity`
                : loan.assetLabel
                  ? 'No value set yet'
                  : 'Track a home or car this loan financed'
            }
            subColor={loan.assetValueMinor && equity < 0 ? theme.colors.expenseText : undefined}
            onPress={onAsset}
            divider
          />
        )}
      </View>
      {state === 'ready' && !accountName && open && (
        <>
          <Text style={styles.hintText}>Add an account first to record payments against this loan.</Text>
          <PrimaryButton title="Add an account" variant="secondary" compact onPress={onAddAccount} />
        </>
      )}
      {state === 'ready' && !!accountName && !!missingCategory && open && (
        <Text style={styles.hintText}>
          The built-in “{missingCategory}” category is missing. Payments need it to record against.
        </Text>
      )}
      {linkedAccountMissing && !!accountName && open && (
        <Text style={styles.hintText}>
          This loan’s original account is unavailable. Payments will go through {accountName} instead.
        </Text>
      )}
    </>
  );
}
