import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import Svg, { Circle } from 'react-native-svg';
import { Text } from '@/components/Text';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { addDaysToIsoDate } from '@/lib/date';
import { dayMonth } from '@/lib/dateLabels';
import { formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import type { DailyExpensePoint, PeriodComparison } from '@/db/reports';
import type { DateRange } from '@/types';
import type { FlowDestination } from './MoneyFlow';
import type { Outlook } from './outlook';
import { ReportTiles, type ReportTileProps } from './ReportTile';
import type { MonthInputs } from './useReportsData';

const money = (minor: number) => formatMoneyDisplay(roundedMinor(minor));
const RING = 2 * Math.PI * 9;
const SPARK_DAYS = 7;

/** The share of income kept, as a small ring. It shows its value at once: nothing draws in from empty. */
function Ring({ share }: { share: number }) {
  const part = Math.max(0, Math.min(1, share));
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9} fill="none" stroke={theme.colors.inkHairline} strokeWidth={4} />
      {part > 0 && (
        <Circle
          cx={12}
          cy={12}
          r={9}
          fill="none"
          stroke={theme.colors.slice.saved}
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={`${RING * part} ${RING}`}
          transform="rotate(-90 12 12)"
        />
      )}
    </Svg>
  );
}

/** The last week's spending as seven bars, the latest day marked. */
function Spark({ points, end }: { points: DailyExpensePoint[]; end: string }) {
  const days = Array.from({ length: SPARK_DAYS }, (_, i) => addDaysToIsoDate(end, i - SPARK_DAYS + 1));
  const totals = days.map((day) =>
    Math.max(
      0,
      points.filter((p) => p.date === day).reduce((sum, p) => sum + p.totalMinor, 0)
    )
  );
  const most = Math.max(1, ...totals);
  return (
    <View style={s.spark}>
      {totals.map((total, i) => (
        <View
          key={days[i]}
          style={[
            s.sparkBar,
            { height: 3 + (19 * total) / most },
            i === SPARK_DAYS - 1 && { backgroundColor: theme.colors.link },
          ]}
        />
      ))}
    </View>
  );
}

function Share({ part, color }: { part: number; color: string }) {
  return (
    <View style={s.share}>
      <View
        style={[s.shareFill, { width: `${Math.max(0, Math.min(1, part)) * 100}%`, backgroundColor: color }]}
      />
    </View>
  );
}

/**
 * The four figures a period leads with. A running month says where it is heading and what is still due; any other
 * period says what was kept, what came in and what a day cost.
 */
export function OverviewFigures({
  current,
  outlook,
  running,
  waiting,
  inputs,
  estimateMinor,
  spentToDateMinor,
  countedDays,
  byMonth,
  inProgress,
  range,
  today,
  periodName,
  points,
  versus,
  onJump,
}: {
  current: PeriodComparison['current'];
  outlook: Outlook | null;
  /** The period is this month. */
  running: boolean;
  /** This month's bills and budgets are still being read. */
  waiting: boolean;
  inputs: MonthInputs | null;
  estimateMinor: number | null;
  spentToDateMinor: number;
  countedDays: number;
  byMonth: boolean;
  inProgress: boolean;
  range: DateRange;
  today: string;
  periodName: string;
  points: DailyExpensePoint[] | undefined;
  versus: string[];
  onJump: (target: FlowDestination) => void;
}) {
  const half = Math.max(0, (useContentWidth() - 2 * SCREEN.gutter - 8) / 2);
  const colors = theme.colors;
  const income = current.incomeMinor;
  const spent = current.expenseMinor;
  const excess = current.excessRefundMinor ?? 0;
  // Rounded parts, so the figures add up as they read. Rows above the spending are refunds in other categories.
  const gross = current.categoryBreakdown.reduce((sum, c) => sum + Math.max(0, c.totalMinor), 0);
  const refunds = Math.max(0, roundedMinor(gross) - roundedMinor(spent));
  const kept = roundedMinor(income) - roundedMinor(spent);
  const end = range.end < today ? range.end : today;
  const spark = points && <Spark points={points} end={end} />;

  const keptTile: ReportTileProps = {
    label: (kept < 0 ? 'Shortfall' : 'Kept') + (inProgress ? ' so far' : ''),
    value: money(Math.abs(kept)),
    note:
      income > 0
        ? kept < 0
          ? `Income covered ${Math.round((100 * income) / spent)}%`
          : `${100 - Math.round((spent / income) * 100)}% of income, with savings`
        : 'no income',
    color: kept < 0 ? colors.expenseText : colors.incomeText,
    lead: true,
    visual: income > 0 ? <Ring share={kept / income} /> : undefined,
  };
  const spentTile: ReportTileProps = {
    label: 'Spent',
    value: money(outlook?.spentMinor ?? spent),
    note: inProgress ? 'so far' : periodName,
    lead: true,
    visual: income > 0 ? <Share part={spent / income} color={colors.coral} /> : undefined,
    onPress: () => onJump('cats'),
    actionLabel: 'Explore spending',
  };
  const incomeTile: ReportTileProps = {
    label: 'Income',
    value: money(income),
    note: 'money in',
    onPress: () => onJump('income'),
    actionLabel: 'Explore income',
  };
  const tiles: ReportTileProps[] = [spentTile];
  if (running) {
    if (outlook) {
      const short = outlook.leftMinor < 0;
      tiles.push({
        label: short ? 'Will overspend' : 'Will keep',
        value: '≈' + money(Math.abs(outlook.leftMinor)),
        note: `of ${money(outlook.incomeMinor)} income`,
        color: short ? colors.expenseText : colors.incomeText,
        lead: true,
        visual: <Ring share={outlook.leftMinor / outlook.incomeMinor} />,
        onPress: () => onJump('income'),
        actionLabel: 'Explore income',
      });
    } else if (estimateMinor != null && income <= 0) {
      tiles.push({
        label: 'Month end',
        value: '≈' + money(estimateMinor),
        note: 'likely spending',
        lead: true,
      });
    } else {
      // Too early in the month for an estimate: what is kept so far, which opens the income.
      tiles.push(
        income > 0
          ? { ...keptTile, onPress: () => onJump('income'), actionLabel: 'Explore income' }
          : { ...incomeTile, lead: true }
      );
    }
    if (inputs) {
      tiles.push({
        label: 'Bills due',
        value: money(inputs.stillDueMinor),
        note: 'still to pay',
        visual: <Feather name="calendar" size={18} color={colors.textMuted} />,
        onPress: () => router.push('/recurring'),
        actionLabel: 'Open recurring bills',
      });
      if (countedDays > 0)
        tiles.push({
          label: 'A day',
          value: money(inputs.everydaySpentMinor / countedDays),
          note: 'bills aside',
        });
    }
  } else {
    tiles.push(keptTile);
    tiles.push(incomeTile);
    if (countedDays > 0 && spentToDateMinor > 0) {
      const months = Math.max(1, countedDays / (365.25 / 12));
      tiles.push({
        label: byMonth ? 'A month' : 'A day',
        value: money(spentToDateMinor / (byMonth ? months : countedDays)),
        note: inProgress ? 'average so far' : 'average',
        visual: byMonth ? undefined : spark,
      });
    }
  }

  const keptSoFar = outlook ? roundedMinor(outlook.incomeMinor) - roundedMinor(outlook.spentMinor) : 0;
  const ahead =
    outlook &&
    `On track to ${outlook.leftMinor < 0 ? 'overspend' : 'keep'} by ${dayMonth(outlook.monthEnd)}.` +
      (outlook.daysLeft > 0
        ? ` Everyday spending: about ${money(outlook.everydayPerDayMinor)} a day for ${outlook.daysLeft} more ${outlook.daysLeft === 1 ? 'day' : 'days'}.`
        : '') +
      (keptSoFar < 0 ? ` ${money(-keptSoFar)} over income so far.` : ` ${money(keptSoFar)} kept so far.`);

  return (
    <View style={s.block}>
      {running && waiting ? (
        <View style={s.waiting} accessibilityLabel="Loading this month’s figures">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} width={half} height={96} radius={theme.radius.xl} />
          ))}
        </View>
      ) : (
        <ReportTiles items={tiles} />
      )}
      {ahead && !waiting && <Text style={s.line}>{ahead}</Text>}
      {refunds > 0 && <Text style={s.line}>{money(refunds)} in refunds offset category spending.</Text>}
      {excess > 0 && <Text style={s.line}>Refunds exceeded spending by {money(excess)}.</Text>}
      {versus.map((line) => (
        <View key={line} style={s.versus}>
          <Feather
            name={line.includes(' more ') ? 'trending-up' : 'trending-down'}
            size={15}
            color={
              line.includes(' spent ') === line.includes(' more ') ? colors.expenseText : colors.incomeText
            }
          />
          <Text style={s.versusText}>{line}</Text>
        </View>
      ))}
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    block: { gap: 8, marginBottom: 10 },
    waiting: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    line: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
      paddingHorizontal: 4,
    },
    versus: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
    versusText: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    spark: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 22 },
    sparkBar: { width: 4, borderRadius: 2, backgroundColor: theme.colors.slice.free },
    share: {
      width: 44,
      height: 6,
      borderRadius: 3,
      overflow: 'hidden',
      backgroundColor: theme.colors.inkHairline,
    },
    shareFill: { height: 6, borderRadius: 3 },
  })
);
