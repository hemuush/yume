import { Pressable, View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { FigureSkeleton } from '@/components/FigureSkeleton';
import { SCREEN, tile } from '@/components/screenStyles';
import { FIGURE_SUB } from '@/constants/textStyles';
import { FigureBlock, figureStyle } from '@/features/shared/FigureBlock';
import { FigureFacts, type FigureFact } from '@/features/shared/FigureFacts';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GAP, ROW_GLYPH } from '@/components/rowMetrics';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { percentText } from '@/lib/savingsGoalProgress';
import { payoffMonthShort } from '@/lib/loanPayoff';
import { LOAN_ATTENTION_DAYS, type LoanTotals, type NextPayment } from './loanTotals';
import type { Loan } from '@/types';
import { daysUntilIsoDate } from '@/lib/date';
import { weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

/**
 * What Loans leads with: what you owe, the debt-free month and how much is repaid, then the EMIs a month, the interest
 * still to pay and anything owed to you; under them, the EMI to pay next. Paid off, or only lending, it says so instead.
 */
export function LoansHero({
  totals,
  next,
  onPay,
  loading,
}: {
  totals: LoanTotals;
  /** The loan to pay first; with `onPay` the card ends in a strip that pays it. */
  next?: NextPayment | null;
  onPay?: (loan: Loan) => void;
  loading?: boolean;
}) {
  const stacked = useStacked();
  if (loading) return <FigureSkeleton />;

  const owes = totals.youOweMinor > 0;
  const onlyLent = !owes && totals.owedToYouMinor > 0;
  const allClear = !owes && !onlyLent;
  const facts: FigureFact[] = owes
    ? [
        { label: 'EMIs a month', value: formatMoney(totals.emiPerMonthMinor) },
        ...(totals.interestLeftMinor > 0
          ? [{ label: 'Interest to go', value: formatMoney(totals.interestLeftMinor) }]
          : []),
        ...(totals.owedToYouMinor > 0
          ? [
              {
                label: 'Owed to you',
                value: formatMoney(totals.owedToYouMinor),
                color: theme.colors.incomeText,
              },
            ]
          : []),
      ]
    : onlyLent
      ? [
          {
            label: totals.activeCount === 1 ? 'Active loan' : 'Active loans',
            value: String(totals.activeCount),
          },
        ]
      : [];

  if (allClear)
    return (
      <FigureBlock
        label="Debt-free"
        figure={
          <Text style={[figureStyle, styles.clear]} numberOfLines={1} adjustsFontSizeToFit>
            Everything is paid off
          </Text>
        }
        sub={`${totals.closedCount} ${totals.closedCount === 1 ? 'loan' : 'loans'} closed`}
      />
    );

  return (
    <View>
      <FigureBlock
        label={onlyLent ? 'Owed to you' : 'You owe'}
        figure={
          <CountUpAmount
            minor={onlyLent ? totals.owedToYouMinor : totals.youOweMinor}
            style={[figureStyle, onlyLent && { color: theme.colors.incomeText }]}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          />
        }
        sub={
          owes ? (
            <Text style={styles.sub}>
              {totals.debtFreeDate && (
                <>
                  <Text>{`Debt-free ${payoffMonthShort(totals.debtFreeDate)}`}</Text>
                  {' · '}
                </>
              )}
              <Text>{`${percentText(totals.repaidFraction, 1)} repaid`}</Text>
            </Text>
          ) : undefined
        }
      >
        {facts.length > 0 && <FigureFacts facts={facts} />}
        {owes && !totals.debtFreeDate && (
          <Text style={styles.note}>A complete payoff schedule isn’t available for every loan.</Text>
        )}
      </FigureBlock>
      {owes && next && onPay && <NextStrip next={next} onPay={onPay} />}
    </View>
  );
}

/** The loan to pay first: what is due (late, soon, or next), its EMI and date, and the Pay button. */
function NextStrip({ next, onPay }: { next: NextPayment; onPay: (loan: Loan) => void }) {
  const days = daysUntilIsoDate(next.dueDate);
  const late = days < 0;
  // Due today is as pressing as late, in the same red as on Home and Plan.
  const pressing = days <= 0;
  const soon = !pressing && days <= LOAN_ATTENTION_DAYS;
  const badge = pressing ? 'bad' : soon ? 'warn' : 'plain';
  const many = next.overdueCount ?? 0;
  const tag = many
    ? `${many} EMIs overdue · ${formatMoney(next.overdueMinor ?? 0)}`
    : late
      ? `Overdue by ${-days} ${days === -1 ? 'day' : 'days'}`
      : days === 0
        ? 'Due today'
        : days === 1
          ? 'Due tomorrow'
          : soon
            ? `Due in ${days} days`
            : 'Next payment';
  const text = many
    ? `${next.loan.counterparty} · oldest was ${weekdayDayMonthMaybeYear(next.dueDate)}`
    : `${next.loan.counterparty} · ${formatMoney(next.emiMinor)} · ${late ? 'was ' : ''}${weekdayDayMonthMaybeYear(next.dueDate)}`;
  return (
    <View style={styles.strip}>
      <IconBadge tone={badge}>
        <MaterialCommunityIcons
          accessible={false}
          name="hand-coin-outline"
          size={ROW_GLYPH}
          color={badgeInk(badge)}
        />
      </IconBadge>
      <View style={styles.stripCopy}>
        <Text style={[styles.stripTag, pressing && styles.stripLate, soon && styles.stripSoon]}>{tag}</Text>
        <Text style={styles.stripText}>{text}</Text>
      </View>
      <Pressable
        onPress={() => onPay(next.loan)}
        accessibilityRole="button"
        accessibilityLabel={`Pay next EMI for ${next.loan.counterparty}`}
        accessibilityHint={`${formatMoney(next.emiMinor)}, ${weekdayDayMonthMaybeYear(next.dueDate)}`}
        style={({ pressed }) => [styles.stripHit, pressed && { opacity: theme.opacity.pressed }]}
      >
        <View style={styles.stripPay}>
          <Text style={styles.stripPayText}>{many > 1 ? 'Pay oldest' : 'Pay'}</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    sub: { ...FIGURE_SUB, fontVariant: ['tabular-nums'] },
    clear: { fontFamily: theme.font.body, fontSize: 34, lineHeight: 44, color: theme.colors.incomeText },
    strip: {
      ...tile(),
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 54,
      marginTop: 20,
      marginHorizontal: SCREEN.gutter,
    },
    stripCopy: { flex: 1, minWidth: 0, paddingVertical: theme.space.row },
    stripTag: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    stripSoon: { color: theme.colors.warnInk },
    stripLate: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText },
    stripText: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    stripHit: { minHeight: 48, minWidth: 48, justifyContent: 'center' },
    // The one filled button on the page: the EMI due first.
    stripPay: {
      minHeight: 36,
      justifyContent: 'center',
      paddingHorizontal: 16,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.coral,
    },
    stripPayText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.onCoral },
    note: {
      marginTop: 10,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
