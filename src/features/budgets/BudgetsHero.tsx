import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { PaceBar } from '@/components/Frost';
import { DaysDial } from '@/components/DaysDial';
import {
  SummaryCard,
  SummaryFacts,
  SummarySide,
  SummaryTop,
  summaryFigureBig,
  summaryNote,
  type SummaryFact,
} from '@/components/SummaryCard';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import type { BudgetsHeroFigures, BudgetsTone } from './budgetsOverview';
import { themedStyles, themedValue } from '@/theme/themedStyles';
import { planWorkspaceCard } from '@/features/plan/plan.styles';
import { useStacked } from '@/hooks/useStacked';

/** The bar's fill takes the month's tone: calm green, amber once ahead of pace, coral once over. */
const FILL = themedValue<Record<BudgetsTone, string>>(() => ({
  ok: theme.colors.slice.saved,
  ahead: theme.colors.slice.due,
  over: theme.colors.slice.spent,
}));

/** What needs a look, in one fact: the budgets over, the ones ahead of pace, or that all is well. */
function lookFact(h: BudgetsHeroFigures): SummaryFact {
  const parts = [
    h.overCount > 0 ? `${h.overCount} over` : null,
    h.aheadCount > 0 ? `${h.aheadCount} ahead` : null,
  ].filter((part): part is string => part !== null);
  if (parts.length === 0) return { label: 'Status', value: 'On track', tone: 'good' };
  return { label: 'Needs a look', value: parts.join(' · '), tone: h.overCount > 0 ? 'bad' : 'warn' };
}

/**
 * First card on Budgets, the same flat summary card as Loans: what's left across all limits this month (or
 * what's over) with the daily allowance and days left beside it, a pace bar with a tick where an even month
 * would be today, and the spent, the limit and what needs a look as small facts.
 */
export function BudgetsHero({
  figures: h,
  ledgerStyle,
}: {
  figures: BudgetsHeroFigures;
  ledgerStyle?: boolean;
}) {
  const stacked = useStacked();
  const over = h.spentMinor > h.limitMinor;
  const daysLeft = h.daysLeft === 0 ? 'Last day' : `${h.daysLeft} ${h.daysLeft === 1 ? 'day' : 'days'} left`;
  const evenPaceMinor = Math.round((h.limitMinor * h.expectedPct) / 100);
  // usedPct is capped at 100 for the bar; the words say how far past the limit it really is.
  const usedPercent = h.limitMinor > 0 ? Math.round((h.spentMinor / h.limitMinor) * 100) : 0;

  return (
    <SummaryCard wash={!ledgerStyle} style={ledgerStyle ? planWorkspaceCard : undefined}>
      <SummaryTop
        label={over ? 'Over this month' : 'Left this month'}
        figure={
          <CountUpAmount
            minor={over ? h.overMinor : h.leftMinor}
            style={[summaryFigureBig, over && { color: theme.colors.expenseText }]}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          />
        }
        side={
          ledgerStyle ? (
            h.perDayMinor != null ? (
              <SummarySide main={`${formatMoney(h.perDayMinor)} a day`} note={daysLeft} />
            ) : (
              <SummarySide main={daysLeft} />
            )
          ) : stacked ? (
            <SummarySide main={daysLeft} />
          ) : (
            <DaysDial total={h.daysInMonth} done={h.daysInMonth - h.daysLeft} daysLeft={h.daysLeft} />
          )
        }
      />
      <View>
        <PaceBar
          animKey="budgets:hero"
          pct={h.usedPct}
          color={FILL[h.tone]}
          marker={h.expectedPct}
          height={8}
          style={styles.bar}
          accessibilityLabel={`${formatMoney(h.spentMinor)} spent of ${formatMoney(h.limitMinor)}. An even month would be at ${formatMoney(evenPaceMinor)} by today.`}
        />
        <View
          style={styles.barCaption}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text style={styles.captionText}>{usedPercent}% used</Text>
          <Text style={styles.captionText}>Even pace {Math.round(h.expectedPct)}%</Text>
        </View>
      </View>
      <SummaryFacts
        facts={[
          { label: 'Spent', value: formatMoney(h.spentMinor) },
          { label: 'Limit', value: formatMoney(h.limitMinor) },
          ...(h.perDayMinor != null && !ledgerStyle
            ? [{ label: 'Left per day', value: formatMoney(h.perDayMinor) }]
            : []),
          lookFact(h),
        ]}
      />
      {!!h.nestedCount && (
        <Text style={styles.note}>Subcategory limits are included in their parent budget totals.</Text>
      )}
    </SummaryCard>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    bar: { marginTop: 0 },
    barCaption: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      gap: 8,
      marginTop: 6,
    },
    captionText: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    note: summaryNote,
  })
);
