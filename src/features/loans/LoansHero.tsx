import { Pressable, View, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { useAnimatedProps } from 'react-native-reanimated';
import { useDrawnValue } from '@/hooks/useDrawnValue';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { Kicker } from '@/components/Frost';
import { SummaryCard, summaryFigureBig, type SummaryFact } from '@/components/SummaryCard';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { percentText } from '@/lib/savingsGoalProgress';
import { payoffMonthShort } from '@/lib/loanPayoff';
import { LOAN_ATTENTION_DAYS, type LoanTotals, type NextPayment } from './loanTotals';
import type { Loan } from '@/types';
import { daysUntilIsoDate } from '@/lib/date';
import { weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { homeInk } from '@/theme/ink';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';
import { LoansHeroSkeleton } from '@/components/PageSkeletons';
import { BalanceLabel } from '@/components/BalanceSummary';

const RING = 100;
const STROKE = 12;
const RADIUS = (RING - STROKE) / 2;
const ROUND = 2 * Math.PI * RADIUS;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** How much of the borrowed money is paid back: a ring with the logo's coral dot where you are. */
function RepaidRing({ fraction }: { fraction: number }) {
  const done = Math.max(0, Math.min(1, fraction));
  const share = useDrawnValue('loans-repaid', done);
  const arc = useAnimatedProps(() => ({ strokeDasharray: `${ROUND * share.value} ${ROUND}` }));
  const dot = useAnimatedProps(() => {
    const angle = share.value * 2 * Math.PI - Math.PI / 2;
    return { cx: RING / 2 + RADIUS * Math.cos(angle), cy: RING / 2 + RADIUS * Math.sin(angle) };
  });
  const angle = done * 2 * Math.PI - Math.PI / 2;
  return (
    <View style={styles.ring}>
      <Svg
        width={RING}
        height={RING}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={RADIUS}
          stroke={theme.colors.home.surface}
          strokeWidth={STROKE}
          fill="none"
        />
        {done > 0 && (
          <AnimatedCircle
            animatedProps={arc}
            cx={RING / 2}
            cy={RING / 2}
            r={RADIUS}
            stroke={theme.colors.link}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${ROUND * done} ${ROUND}`}
            transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
            fill="none"
          />
        )}
        <AnimatedCircle
          animatedProps={dot}
          cx={RING / 2 + RADIUS * Math.cos(angle)}
          cy={RING / 2 + RADIUS * Math.sin(angle)}
          r={6}
          fill={theme.colors.coral}
          stroke={theme.colors.home.surface}
          strokeWidth={2}
        />
      </Svg>
      <View style={styles.ringCentre}>
        <Text style={styles.ringText} maxFontSizeMultiplier={1.2}>
          {percentText(done, 1)}
          <Text style={styles.ringSub}>{'\nrepaid'}</Text>
        </Text>
      </View>
    </View>
  );
}

/**
 * First card on Loans: how much is repaid as a ring, beside what you owe, the debt-free month, the EMIs a month, the
 * interest still to pay and anything owed to you; under them, the EMI to pay next. Paid off, or only lending, it says
 * so instead.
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
  if (loading) {
    return (
      <SummaryCard wash>
        <LoansHeroSkeleton />
      </SummaryCard>
    );
  }

  const owes = totals.youOweMinor > 0;
  const onlyLent = !owes && totals.owedToYouMinor > 0;
  const allClear = !owes && !onlyLent;
  const facts: SummaryFact[] = owes
    ? [
        { label: 'EMIs a month', value: formatMoney(totals.emiPerMonthMinor) },
        ...(totals.interestLeftMinor > 0
          ? [{ label: 'Interest to go', value: formatMoney(totals.interestLeftMinor) }]
          : []),
        ...(totals.owedToYouMinor > 0
          ? [{ label: 'Owed to you', value: formatMoney(totals.owedToYouMinor), tone: 'good' as const }]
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

  return (
    <SummaryCard wash>
      {allClear ? (
        <View style={styles.clear}>
          <Kicker icon="check">Debt-free</Kicker>
          <Text style={styles.title}>Everything is paid off</Text>
          <Text style={styles.clearSub}>
            {totals.closedCount} {totals.closedCount === 1 ? 'loan' : 'loans'} closed
          </Text>
        </View>
      ) : (
        <>
          <View style={[styles.summary, stacked && styles.summaryStacked]}>
            {owes && <RepaidRing fraction={totals.repaidFraction} />}
            <View style={[styles.summaryCopy, stacked && styles.summaryCopyStacked]}>
              <BalanceLabel icon="bank-outline">{onlyLent ? 'Owed to you' : 'You owe'}</BalanceLabel>
              <CountUpAmount
                minor={onlyLent ? totals.owedToYouMinor : totals.youOweMinor}
                style={[summaryFigureBig, onlyLent && { color: theme.colors.incomeText }]}
                numberOfLines={stacked ? undefined : 1}
                adjustsFontSizeToFit={!stacked}
              />
              {owes && totals.debtFreeDate && (
                <Text style={styles.debtFree}>{`Debt-free ${payoffMonthShort(totals.debtFreeDate)}`}</Text>
              )}
              <View style={styles.facts}>
                {facts.map((fact) => (
                  <View key={fact.label}>
                    <Text style={styles.factLabel}>{fact.label}</Text>
                    <Text style={[styles.factValue, fact.tone === 'good' && styles.factGood]}>
                      {fact.value}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
          {owes && next && onPay && <NextStrip next={next} onPay={onPay} />}
          {owes && !totals.debtFreeDate && (
            <Text style={styles.note}>A complete payoff schedule isn’t available for every loan.</Text>
          )}
        </>
      )}
    </SummaryCard>
  );
}

/** The loan to pay first: what is due (late, soon, or next), its EMI and date, and the Pay button. */
function NextStrip({ next, onPay }: { next: NextPayment; onPay: (loan: Loan) => void }) {
  const days = daysUntilIsoDate(next.dueDate);
  const late = days < 0;
  // Due today is as pressing as late, in the same red as on Home and Plan.
  const pressing = days <= 0;
  const soon = !pressing && days <= LOAN_ATTENTION_DAYS;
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
    summary: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    summaryStacked: { flexDirection: 'column', alignItems: 'stretch' },
    summaryCopy: { flex: 1, minWidth: 0 },
    summaryCopyStacked: { flex: 0 },
    ring: { width: RING, height: RING, alignSelf: 'center' },
    ringCentre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    ringText: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      lineHeight: 20,
      textAlign: 'center',
      color: theme.colors.textPrimary,
    },
    ringSub: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
    debtFree: { fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.incomeText },
    facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 2, marginTop: 4 },
    factLabel: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    factValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      fontVariant: ['tabular-nums'],
      color: homeInk.text,
    },
    factGood: { color: theme.colors.incomeText },
    strip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingStart: 12,
      paddingEnd: 2,
      minHeight: 48,
      borderRadius: 22,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
    },
    stripCopy: { flex: 1, minWidth: 0, paddingVertical: 8, gap: 3 },
    stripTag: { fontFamily: theme.font.bodyBold, fontSize: 12, color: homeInk.secondary },
    stripSoon: { color: theme.colors.warnInk },
    stripLate: { color: theme.colors.expenseText },
    stripText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: homeInk.text },
    stripHit: { minHeight: 46, minWidth: 44, justifyContent: 'center', paddingHorizontal: 6 },
    stripPay: {
      paddingHorizontal: 18,
      paddingVertical: 7,
      borderRadius: 17,
      backgroundColor: theme.colors.action,
    },
    stripPayText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.onInk },
    note: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
    clear: { gap: 8, paddingBottom: 10 },
    clearSub: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
    },
    title: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.textPrimary },
  })
);
