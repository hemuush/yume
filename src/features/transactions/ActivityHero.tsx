import { useState } from 'react';
import { Collapsible } from '@/components/Collapsible';
import { View, Pressable, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import ReanimatedAnimated from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { useStacked } from '@/hooks/useStacked';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { homeInk } from '@/theme/ink';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { usePeriodSlide } from './usePeriodSlide';

/**
 * Activity's top, in Home's colours: what was spent in the period as one figure, how it compares with the period before,
 * a link to Insights, and (children) the calendar or the week's columns. Only the figures glide in. The calendar already follows the finger.
 */
export function ActivityHero({
  periodKey,
  direction,
  spentMinor,
  expenseChangeMinor,
  entryCount,
  compareLabel,
  viewScope,
  current,
  coming = false,
  narrowedTo,
  calendarOpen = false,
  onToggleCalendar,
  selectedDateLabel,
  onInsights,
  children,
  footer,
}: {
  periodKey: string;
  /** The step that led here (+1 forward, -1 back, 0 for a picked period): which way the figures glide in. */
  direction: -1 | 0 | 1;
  spentMinor: number;
  /** This period's spend less the comparison period's; null when there is nothing to compare. */
  expenseChangeMinor: number | null;
  entryCount?: number;
  /** What the change compares with: "last week", "October"… */
  compareLabel: string;
  viewScope: 'week' | 'month';
  /** The period shown is this week or month. */
  current: boolean;
  /** The whole period is still to come: its entries are dated ahead. */
  coming?: boolean;
  /** The category the list is narrowed to; the figure then counts only that, and the comparison steps aside. */
  narrowedTo: string | null;
  calendarOpen?: boolean;
  onToggleCalendar?: () => void;
  selectedDateLabel?: string;
  onInsights: () => void;
  children?: React.ReactNode;
  /** Last in the card: where the money went. */
  footer?: React.ReactNode;
}) {
  const slideStyle = usePeriodSlide(periodKey, direction);
  // A finger is on the calendar toggle: build the month now, so it glides open with the tap.
  const [warm, setWarm] = useState(false);
  // The day bar below the card names the picked day, so this does not say it a second time.
  const calendarAction = calendarOpen ? 'Hide calendar' : selectedDateLabel ? 'Change day' : 'Choose a day';
  const stacked = useStacked();
  const kicker = narrowedTo
    ? `${narrowedTo === 'matching entries' ? 'Spent in' : 'Spent on'} ${narrowedTo}${current ? ` this ${viewScope}` : ''}`
    : current
      ? `Spent this ${viewScope}`
      : coming
        ? 'Spending to come'
        : 'Spent';
  const change = narrowedTo ? null : expenseChangeMinor;
  const more = change != null && change > 0;
  return (
    <View style={styles.hero}>
      {/* The same sky wash as Home’s month card, kept inside the card’s own corners. */}
      <LinearGradient
        pointerEvents="none"
        colors={[homeInk.panelTop, homeInk.panelBottom]}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.heroWash}
      />
      <View>
        <View style={[styles.summary, stacked && styles.summaryStacked]}>
          <ReanimatedAnimated.View style={[styles.metrics, slideStyle]}>
            <Text style={styles.kicker}>{kicker}</Text>
            <CountUpAmount
              minor={spentMinor}
              style={styles.figure}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            />
          </ReanimatedAnimated.View>
          <Pressable
            onPress={onInsights}
            style={withPressed(styles.insights)}
            accessibilityRole="button"
            accessibilityLabel={`${kicker}, ${formatMoney(spentMinor)}. Open insights`}
          >
            <View style={styles.insightsPill}>
              <Feather name="bar-chart-2" size={16} color={homeInk.link} />
              <Text style={styles.insightsText}>Insights</Text>
            </View>
          </Pressable>
        </View>
        {change != null && change !== 0 ? (
          <Text style={styles.changeText}>
            <Text style={[styles.changeAmount, { color: more ? homeInk.negative : homeInk.positive }]}>
              {formatMoney(Math.abs(change))} {more ? 'more' : 'less'}
            </Text>{' '}
            than {compareLabel}
          </Text>
        ) : entryCount != null ? (
          <Text style={styles.changeText}>
            {entryCount} {entryCount === 1 ? 'entry' : 'entries'}
          </Text>
        ) : null}
      </View>
      {children && viewScope === 'month' && onToggleCalendar && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={calendarAction}
          accessibilityState={{ expanded: calendarOpen }}
          onPressIn={() => setWarm(true)}
          onPress={() => {
            haptics.tap();
            onToggleCalendar();
          }}
          style={withPressed(styles.calendarToggle)}
        >
          <Feather name="calendar" size={16} color={homeInk.link} />
          <Text style={styles.toggleText}>{calendarAction}</Text>
          <Feather name={calendarOpen ? 'chevron-up' : 'chevron-down'} size={16} color={homeInk.link} />
        </Pressable>
      )}
      {children &&
        (viewScope === 'week' ? (
          <View style={styles.weekChart}>{children}</View>
        ) : (
          <Collapsible open={calendarOpen} warm={warm} estimate={300}>
            {() => <View style={styles.calendar}>{children}</View>}
          </Collapsible>
        ))}
      {footer}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hero: {
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
      // The list rows' own side inset, so the figures and the entries below start on one line.
      paddingHorizontal: 12,
      paddingTop: 12,
      paddingBottom: 4,
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.home.surface,
      borderColor: theme.colors.home.edge,
      borderWidth: StyleSheet.hairlineWidth,
      ...theme.shadow.card,
    },
    heroWash: { ...StyleSheet.absoluteFill, borderRadius: theme.radius.xl },
    // The week's columns stand on the plain surface, under the card's tinted top.
    weekChart: {
      marginTop: 6,
      marginHorizontal: -12,
      marginBottom: -4,
      paddingHorizontal: 12,
      paddingTop: 8,
      paddingBottom: 4,
      backgroundColor: theme.colors.home.surface,
      borderBottomLeftRadius: theme.radius.xl,
      borderBottomRightRadius: theme.radius.xl,
    },
    calendar: {
      marginTop: 4,
      paddingTop: 2,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: homeInk.divider,
    },
    calendarToggle: {
      marginTop: 4,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: homeInk.divider,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    toggleText: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 15, color: homeInk.link },
    summary: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    summaryStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 0 },
    metrics: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
    kicker: { fontFamily: theme.font.bodyMedium, fontSize: 13, lineHeight: 17, color: homeInk.secondary },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -0.9,
      fontVariant: ['tabular-nums'],
      color: homeInk.text,
    },
    changeText: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: homeInk.secondary,
      lineHeight: 18,
    },
    changeAmount: {
      fontFamily: theme.font.bodyBold,
      fontVariant: ['tabular-nums'],
    },
    insights: {
      minHeight: 44,
      justifyContent: 'center',
    },
    insightsPill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 18,
      backgroundColor: theme.colors.home.surface,
    },
    insightsText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: homeInk.link },
  })
);
