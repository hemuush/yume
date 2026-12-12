import { Pressable, View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { Skeleton } from '@/components/Skeleton';
import { GLASS } from '@/components/Glass';
import { InsightDisclosure } from '@/components/InsightCard';
import { GrowFill } from '@/components/GrowFill';
import { Kicker } from '@/components/Frost';
import {
  SummaryCard,
  SummaryFacts,
  SummarySide,
  SummaryTop,
  summaryFigureBig,
  type SummaryFact,
} from '@/components/SummaryCard';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { formatRatioPct } from '@/lib/format';
import { payoffMonthShort } from '@/lib/loanPayoff';
import { loanBarTone } from './loanIdentity';
import {
  LOAN_ATTENTION_DAYS,
  type DebtShare,
  type LoanSegment,
  type LoanTotals,
  type NextPayment,
} from './loanTotals';
import type { Loan } from '@/types';
import { daysUntilIsoDate } from '@/lib/date';
import { weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { homeInk } from '@/features/home/homeInk';
import type { Timeline } from './timelineLayout';
import { themedStyles } from '@/theme/themedStyles';
import { planWorkspaceCard } from '@/features/plan/plan.styles';
import { useStacked } from '@/hooks/useStacked';

/**
 * First card on Loans, the same flat summary card as Home, Activity and Reports. What you owe, with the
 * debt-free month and the repaid share beside it; the split of that debt in each loan's own colour (the same
 * colour as its card below); EMIs a month, interest still to pay and anything owed to you as small facts; and
 * the payoff timeline, one line per loan, behind a disclosure. Paid off, or only lending, it says so instead.
 */
export function LoansHero({
  totals,
  shares,
  segments,
  next,
  onPay,
  hues,
  timeline,
  loading,
  ledgerStyle,
}: {
  totals: LoanTotals;
  shares: DebtShare[];
  /** One bar segment per open loan, filled by what is repaid; without it the bar splits what is still owed. */
  segments?: LoanSegment[];
  /** The loan to pay first; with `onPay` the card ends in a strip that pays it. */
  next?: NextPayment | null;
  onPay?: (loan: Loan) => void;
  hues: Record<string, string>;
  /** Borrowed loans laid out from today to the last EMI; null when none has an end date. */
  timeline?: Timeline | null;
  loading?: boolean;
  ledgerStyle?: boolean;
}) {
  const stacked = useStacked();
  if (loading) {
    return (
      <SummaryCard wash={!ledgerStyle} style={ledgerStyle ? [planWorkspaceCard, styles.planHero] : undefined}>
        <Skeleton width={70} height={10} radius={4} />
        <Skeleton width={160} height={22} radius={6} />
        <Skeleton width={200} height={14} radius={5} />
      </SummaryCard>
    );
  }

  const owes = totals.youOweMinor > 0;
  const onlyLent = !owes && totals.owedToYouMinor > 0;
  const allClear = !owes && !onlyLent;
  const tone = (id: string) => loanBarTone(hues[id] ?? theme.colors.idGold);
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
    <SummaryCard wash={!ledgerStyle} style={ledgerStyle ? [planWorkspaceCard, styles.planHero] : undefined}>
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
          <SummaryTop
            label={onlyLent ? 'Owed to you' : ledgerStyle ? 'Principal remaining' : 'You owe'}
            figure={
              <CountUpAmount
                minor={onlyLent ? totals.owedToYouMinor : totals.youOweMinor}
                style={[
                  summaryFigureBig,
                  ledgerStyle && styles.planFigure,
                  onlyLent && { color: theme.colors.incomeText },
                ]}
                numberOfLines={stacked ? undefined : 1}
                adjustsFontSizeToFit={!stacked}
              />
            }
            side={
              owes ? (
                <SummarySide
                  main={`${formatRatioPct(totals.repaidFraction)} repaid so far`}
                  note={
                    totals.debtFreeDate ? `Debt-free ${payoffMonthShort(totals.debtFreeDate)}` : undefined
                  }
                />
              ) : undefined
            }
          />

          {owes && ledgerStyle && (
            <View
              style={styles.repaidTrack}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <View
                style={[
                  styles.repaidFill,
                  { width: `${Math.max(0, Math.min(1, totals.repaidFraction)) * 100}%` },
                ]}
              />
            </View>
          )}
          {owes && !ledgerStyle && segments && segments.length > 0 ? (
            <View
              style={styles.share}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {segments.map((s) => (
                <View key={s.id} style={[styles.segment, styles.segmentRest, { flexGrow: s.principalMinor }]}>
                  <View
                    style={[
                      styles.segmentFill,
                      {
                        width: `${Math.max(0, Math.min(1, s.repaidFraction)) * 100}%`,
                        backgroundColor: tone(s.id),
                      },
                    ]}
                  />
                </View>
              ))}
            </View>
          ) : (
            owes &&
            !ledgerStyle &&
            shares.length > 0 && (
              <View
                style={styles.share}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                {shares.map((s) => (
                  <View
                    key={s.id}
                    style={[styles.segment, { flexGrow: s.fraction, backgroundColor: tone(s.id) }]}
                  />
                ))}
              </View>
            )
          )}

          {owes && !ledgerStyle && next && onPay ? (
            <NextStrip next={next} onPay={onPay} />
          ) : (
            <SummaryFacts facts={facts} />
          )}
          {owes && !totals.debtFreeDate && (
            <Text style={styles.note}>A complete payoff schedule is not available for every loan.</Text>
          )}

          {owes && !ledgerStyle && <LoanPayoffTools timeline={timeline} shares={shares} />}
        </>
      )}
    </SummaryCard>
  );
}

/** The loan to pay first: what is due (late, soon, or next), its EMI and date, and the Pay button. */
function NextStrip({ next, onPay }: { next: NextPayment; onPay: (loan: Loan) => void }) {
  const days = daysUntilIsoDate(next.dueDate);
  const late = days < 0;
  const soon = !late && days <= LOAN_ATTENTION_DAYS;
  const tag = late
    ? `Overdue ${-days} ${days === -1 ? 'day' : 'days'}`
    : days === 0
      ? 'Due today'
      : days === 1
        ? 'Due tomorrow'
        : soon
          ? 'Due soon'
          : 'Next payment';
  const text = `${next.loan.counterparty} · ${formatMoney(next.emiMinor)} · ${late ? 'was ' : ''}${weekdayDayMonthMaybeYear(next.dueDate)}`;
  return (
    <View style={styles.strip}>
      <View style={styles.stripCopy}>
        <Text style={[styles.stripTag, late && styles.stripLate, soon && styles.stripSoon]}>{tag}</Text>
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
          <Text style={styles.stripPayText}>Pay</Text>
        </View>
      </Pressable>
    </View>
  );
}

/** Payoff projections are useful only when every borrowed balance is represented. */
export function LoanPayoffTools({
  timeline,
  shares,
  action,
  embedded = false,
}: {
  timeline?: Timeline | null;
  shares: DebtShare[];
  action?: React.ReactNode;
  embedded?: boolean;
}) {
  const complete =
    timeline &&
    timeline.rows.length > 0 &&
    shares.every((share) => timeline.rows.some((row) => row.id === share.id));
  if (!complete && !action) return null;
  return (
    <View style={embedded ? [planWorkspaceCard, styles.planTools] : styles.timeline}>
      {complete && timeline && (
        <InsightDisclosure title="Payoff timeline">
          <View style={styles.lanes}>
            {timeline.rows.map((row) => (
              <View key={row.id} style={styles.lane}>
                <View style={styles.laneHead}>
                  <Text style={styles.laneName}>{row.name}</Text>
                  <Text style={styles.laneDate}>{payoffMonthShort(row.endDate)}</Text>
                </View>
                <View style={styles.laneTrack}>
                  <GrowFill
                    animKey={`loan-timeline:${row.id}`}
                    pct={row.fraction * 100}
                    style={[styles.laneFill, { backgroundColor: theme.colors.action }]}
                  />
                </View>
              </View>
            ))}
            <View
              style={styles.axis}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Text style={styles.axisText}>Now</Text>
              {timeline.midYear !== null && <Text style={styles.axisText}>{timeline.midYear}</Text>}
              <Text style={[styles.axisText, styles.axisEnd]}>Debt-free {timeline.endYear}</Text>
            </View>
          </View>
        </InsightDisclosure>
      )}
      {action && <View style={complete && styles.timeline}>{action}</View>}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    planHero: {
      marginTop: 4,
      paddingHorizontal: 14,
      paddingVertical: 14,
      gap: 10,
    },
    planTools: { marginTop: 16, paddingHorizontal: 14, paddingVertical: 4 },
    planFigure: { fontFamily: theme.font.bodyBold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
    repaidTrack: {
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.inkHairline,
      overflow: 'hidden',
    },
    repaidFill: { height: '100%', borderRadius: 4, backgroundColor: theme.colors.link },
    share: { flexDirection: 'row', gap: 3, height: 12, borderRadius: 6, overflow: 'hidden' },
    segment: { flexBasis: 0, minWidth: 6, height: 12, borderRadius: 6 },
    segmentRest: { backgroundColor: homeInk.rest, overflow: 'hidden' },
    segmentFill: { height: '100%' },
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
    stripTag: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: homeInk.secondary },
    stripSoon: { color: theme.colors.warnInk },
    stripLate: { color: theme.colors.expenseText },
    stripText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: homeInk.text },
    stripHit: { minHeight: 46, minWidth: 44, justifyContent: 'center', paddingHorizontal: 6 },
    stripPay: {
      paddingHorizontal: 18,
      paddingVertical: 7,
      borderRadius: 17,
      backgroundColor: theme.colors.coral,
    },
    stripPayText: { fontFamily: theme.font.bodyBold, fontSize: 13.5, color: theme.colors.onCoral },
    note: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
    clear: { gap: 8, paddingBottom: 10 },
    clearSub: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
    },
    title: { fontFamily: theme.font.roundedBold, fontSize: 15, color: theme.colors.textPrimary },
    timeline: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.divider,
    },
    lanes: { gap: 8, paddingBottom: 10 },
    lane: { gap: 5 },
    laneHead: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      gap: 6,
    },
    laneName: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 12,
      color: theme.colors.textPrimary,
    },
    laneDate: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textMuted },
    laneTrack: {
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.inkWash,
      overflow: 'hidden',
    },
    laneFill: { height: '100%', borderRadius: 4 },
    axis: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      borderTopWidth: 1,
      borderTopColor: GLASS.edge,
      borderStyle: 'dashed',
      paddingTop: 6,
    },
    axisText: { fontFamily: theme.font.bodyMedium, fontSize: 11, color: theme.colors.textMuted },
    axisEnd: { fontFamily: theme.font.bodyBold, color: theme.colors.incomeText },
  })
);
