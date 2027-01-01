import { StyleSheet, View } from 'react-native';
import ReanimatedAnimated from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { CountUpAmount } from '@/components/CountUpAmount';
import { SoftLight } from '@/components/SoftLight';
import { Text } from '@/components/Text';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { FigureFacts } from '@/features/shared/FigureFacts';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { usePrivacy } from '@/theme/PrivacyContext';
import { SpendBarChart } from './SpendBarChart';
import type { SpendBar } from './spendChart';
import { usePeriodSlide } from './usePeriodSlide';

/**
 * What the Insights sheet shows: the period's spending and its change, the bars, then money in and what is left.
 * They enter together on a period step. `periodKey` = period shown; `direction` = step (+1 forward, -1 back, 0 for a
 * scope switch or a picked month).
 */
export function TransactionsHeadline({
  periodKey,
  direction,
  expenseMinor,
  incomeMinor,
  expenseChangeMinor,
  viewScope,
  compareLabel,
  bars,
  onPressDay,
  selectedKey,
  current = false,
  narrowedTo = null,
}: {
  periodKey: string;
  direction: -1 | 0 | 1;
  expenseMinor: number;
  incomeMinor: number;
  /** This period's spend less the comparison period's; null when there is nothing to compare. */
  expenseChangeMinor: number | null;
  viewScope: 'week' | 'month';
  /** What the change pill compares with. */
  compareLabel: string;
  bars: SpendBar[];
  onPressDay: (key: string) => void;
  /** The tapped bar, if any (see SpendBarChart's `selectedKey`). */
  selectedKey: string | null;
  /** The period shown is this week or month: the kicker says so ("Spent this week"); otherwise just "Spent". */
  current?: boolean;
  /** The category (or "3 categories") the list is filtered to; the bars passed in hold only its spending. */
  narrowedTo?: string | null;
}) {
  const slideStyle = usePeriodSlide(periodKey, direction);
  const { hideAmounts } = usePrivacy();
  const net = incomeMinor - expenseMinor;
  const change = expenseChangeMinor;
  // Narrowed to a category (a chip above the list): the figure is what the bars hold for it, and the comparison and
  // cash flow, which are about the whole period, step aside.
  const narrowed = !!narrowedTo;
  // What a day cost so far: the days that have happened, empty ones too (an empty day is a cheap one).
  const elapsed = bars.filter((bar) => !bar.state);
  const averageMinor =
    elapsed.length > 1
      ? Math.round(elapsed.reduce((sum, bar) => sum + bar.totalMinor, 0) / elapsed.length)
      : null;
  const kicker = narrowed
    ? `${narrowedTo === 'matching entries' ? 'Spent in' : 'Spent on'} ${narrowedTo}${current ? ` this ${viewScope}` : ''}`
    : current
      ? `Spent this ${viewScope}`
      : 'Spent';
  return (
    <ReanimatedAnimated.View style={[styles.wrap, slideStyle]}>
      <View style={styles.lead}>
        <SoftLight size={340} />
        <Text style={styles.kicker}>{kicker}</Text>
        <CountUpAmount
          key={`${periodKey}:${narrowedTo ?? ''}`}
          minor={expenseMinor}
          style={styles.figure}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
        />
        {!narrowed && change != null && change !== 0 && (
          <View
            style={styles.change}
            accessible
            accessibilityLabel={`${formatMoney(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than ${compareLabel}`}
          >
            <Feather
              name={change > 0 ? 'arrow-up-right' : 'arrow-down-right'}
              size={12}
              color={change > 0 ? theme.colors.expenseText : theme.colors.incomeText}
            />
            <Text style={styles.changeText}>
              <Text style={[styles.changeValue, change > 0 ? styles.expense : styles.income]}>
                {formatMoney(Math.abs(change))} {change > 0 ? 'more' : 'less'}
              </Text>{' '}
              than {compareLabel}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.chart}>
        <SpendBarChart
          bars={bars}
          onPressDay={onPressDay}
          selectedKey={selectedKey}
          dates={viewScope === 'week'}
          averageMinor={narrowed ? null : averageMinor}
        />
      </View>
      {/* Money in less spending is what went to savings, so neither shows while amounts are hidden. */}
      {!hideAmounts && !narrowed && incomeMinor > 0 && (
        <FigureFacts
          facts={[
            { label: 'Money in', value: formatMoney(incomeMinor), color: theme.colors.incomeText },
            {
              label: 'Left',
              value: `${net > 0 ? '+' : net < 0 ? '−' : ''}${formatMoney(Math.abs(net))}`,
              color: net > 0 ? theme.colors.incomeText : net < 0 ? theme.colors.expenseText : undefined,
            },
          ]}
        />
      )}
    </ReanimatedAnimated.View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { paddingBottom: 6 },
    lead: { alignItems: 'center', minWidth: 0, paddingTop: 12, paddingBottom: 8 },
    kicker: { ...FIGURE_LABEL },
    figure: { ...FIGURE, alignSelf: 'stretch' },
    change: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    changeText: { ...FIGURE_SUB, flexShrink: 1 },
    changeValue: { fontFamily: theme.font.bodyBold, fontVariant: ['tabular-nums'] },
    chart: { marginTop: 12 },
    income: { color: theme.colors.incomeText },
    expense: { color: theme.colors.expenseText },
  })
);
