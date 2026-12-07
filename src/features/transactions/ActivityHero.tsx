import { View, Pressable, StyleSheet } from 'react-native';
import ReanimatedAnimated from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { useStacked } from '@/hooks/useStacked';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { homeInk } from '@/features/home/homeInk';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { usePeriodSlide } from './usePeriodSlide';

/**
 * Activity's top, in Home's colours: what was spent in the period as one figure, how it compares with the period before,
 * a link to Insights, and (children) the calendar or the week's columns. Everything but the picker glides in with the
 * period, like Insights (usePeriodSlide).
 */
export function ActivityHero({
  periodKey,
  direction,
  spentMinor,
  expenseChangeMinor,
  compareLabel,
  viewScope,
  current,
  narrowedTo,
  onInsights,
  children,
}: {
  periodKey: string;
  /** The step that led here (+1 forward, -1 back, 0 for a picked period): which way the figures glide in. */
  direction: -1 | 0 | 1;
  spentMinor: number;
  /** This period's spend less the comparison period's; null when there is nothing to compare. */
  expenseChangeMinor: number | null;
  /** What the change compares with: "last week", "October"… */
  compareLabel: string;
  viewScope: 'week' | 'month';
  /** The period shown is this week or month. */
  current: boolean;
  /** The category the list is narrowed to; the figure then counts only that, and the comparison steps aside. */
  narrowedTo: string | null;
  onInsights: () => void;
  children?: React.ReactNode;
}) {
  const slideStyle = usePeriodSlide(periodKey, direction);
  const stacked = useStacked();
  const kicker = narrowedTo
    ? `${narrowedTo === 'matching entries' ? 'Spent in' : 'Spent on'} ${narrowedTo}${current ? ` this ${viewScope}` : ''}`
    : current
      ? `Spent this ${viewScope}`
      : 'Spent';
  const change = narrowedTo ? null : expenseChangeMinor;
  const more = change != null && change > 0;
  return (
    <View style={styles.hero}>
      <ReanimatedAnimated.View style={slideStyle}>
        <View style={[styles.summary, stacked && styles.summaryStacked]}>
          <View style={styles.metrics}>
            <Text style={styles.kicker}>{kicker}</Text>
            <CountUpAmount
              key={`${periodKey}:${narrowedTo ?? ''}`}
              minor={spentMinor}
              style={styles.figure}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            />
          </View>
          <Pressable
            onPress={onInsights}
            style={withPressed(styles.insights)}
            accessibilityRole="button"
            accessibilityLabel={`${kicker}, ${formatMoney(spentMinor)}. Open insights`}
          >
            <Text style={styles.insightsText}>Insights</Text>
            <Feather name="chevron-right" size={14} color={homeInk.link} />
          </Pressable>
        </View>
        {change != null && change !== 0 && (
          <View style={styles.changeRow}>
            <View style={styles.pill}>
              <Text style={styles.pillText}>
                {more ? '↑ ' : '↓ '}
                {formatMoney(Math.abs(change))}
              </Text>
            </View>
            <Text style={styles.changeText}>vs {compareLabel}</Text>
          </View>
        )}
        {children}
      </ReanimatedAnimated.View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hero: { marginHorizontal: SCREEN.gutter, marginTop: theme.layout.screenTopGap },
    summary: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    summaryStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 4 },
    metrics: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
    kicker: { fontFamily: theme.font.body, fontSize: 13.5, color: homeInk.secondary },
    figure: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 28,
      lineHeight: 37,
      letterSpacing: -1.6,
      fontVariant: ['tabular-nums'],
      color: homeInk.text,
    },
    changeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 4,
    },
    pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12, backgroundColor: homeInk.chip },
    pillText: {
      fontFamily: theme.font.bodyBold,
      fontSize: 12.5,
      fontVariant: ['tabular-nums'],
      color: homeInk.secondary,
    },
    changeText: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    insights: {
      alignSelf: 'flex-start',
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: homeInk.divider,
      backgroundColor: theme.colors.home.surface,
    },
    insightsText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: homeInk.link },
  })
);
