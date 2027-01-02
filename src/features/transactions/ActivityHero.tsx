import { useState } from 'react';
import { Collapsible } from '@/components/Collapsible';
import { View, Pressable, StyleSheet } from 'react-native';
import ReanimatedAnimated from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { SoftLight } from '@/components/SoftLight';
import { CountUpAmount } from '@/components/CountUpAmount';
import { DashedKey } from '@/components/DashedLine';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB, LINK } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { formatMoney, formatMoneyDisplay } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { usePeriodSlide } from './usePeriodSlide';
import { FoldChevron } from '@/components/FoldChevron';
import { useStacked } from '@/hooks/useStacked';
import Feather from '@expo/vector-icons/Feather';

/**
 * Activity's top, straight on the page over the soft light as Home's ring and You's total are: what was spent in the
 * period (at the left) and how it compares with the period before, with a week's capsules (children) beside it, or a
 * month's calendar toggle under it; then (footer) where the money went, with the link to Insights at the end of its
 * row. It stays short so the list comes into view early.
 * On a narrow phone or at large text the capsules go under the figure instead of beside it. Only the figures glide in.
 * The calendar already follows the finger.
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
  averageMinor = 0,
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
  /** The week's daily average, drawn dashed across its capsules and named under the figure; 0 leaves it out. */
  averageMinor?: number;
  onInsights: () => void;
  children?: React.ReactNode;
  /** Under the picture: where the money went, handed the Insights link to end its row with. */
  footer?: (insights: React.ReactNode) => React.ReactNode;
}) {
  const slideStyle = usePeriodSlide(periodKey, direction);
  const stacked = useStacked();
  // A finger is on the calendar toggle: build the month now, so it glides open with the tap.
  const [warm, setWarm] = useState(false);
  // The day bar below the card names the picked day, so this does not say it a second time.
  const calendarAction = calendarOpen ? 'Hide calendar' : selectedDateLabel ? 'Change day' : 'Choose a day';
  const kicker = narrowedTo
    ? `${narrowedTo === 'matching entries' ? 'Spent in' : 'Spent on'} ${narrowedTo}${current ? ` this ${viewScope}` : ''}`
    : current
      ? `Spent this ${viewScope}`
      : coming
        ? 'Spending to come'
        : 'Spent';
  const change = narrowedTo ? null : expenseChangeMinor;
  const more = change != null && change > 0;
  const week = viewScope === 'week';
  // The week's capsules stand beside the figure; a narrow phone or large text puts them under it.
  const beside = week && !!children && !stacked;
  const insights = (
    <Pressable
      onPress={onInsights}
      hitSlop={8}
      style={withPressed(styles.insights)}
      accessibilityRole="button"
      accessibilityLabel={`${kicker}, ${formatMoney(spentMinor)}. Open insights`}
    >
      <Text style={styles.insightsText}>Insights</Text>
      <Feather name="chevron-right" size={15} color={theme.colors.link} />
    </Pressable>
  );
  const figures = (
    <View style={[styles.figures, beside && styles.figuresBeside]}>
      {/* Behind the figure, as on Home and You: nothing here stands on a tile. */}
      <SoftLight size={320} height={240} />
      <ReanimatedAnimated.View style={slideStyle}>
        <Text style={styles.kicker}>{kicker}</Text>
        <CountUpAmount
          minor={spentMinor}
          style={styles.figure}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        />
      </ReanimatedAnimated.View>
      {change != null && change !== 0 ? (
        <Text style={styles.changeText}>
          <Text
            style={[
              styles.changeAmount,
              { color: more ? theme.colors.expenseText : theme.colors.incomeText },
            ]}
          >
            {formatMoney(Math.abs(change))} {more ? 'more' : 'less'}
          </Text>{' '}
          than {compareLabel}
        </Text>
      ) : entryCount != null ? (
        <Text style={styles.changeText}>
          {entryCount} {entryCount === 1 ? 'entry' : 'entries'}
        </Text>
      ) : null}
      {week && averageMinor > 0 && (
        <View style={styles.average}>
          <DashedKey>{`Average ${formatMoneyDisplay(averageMinor)} a day`}</DashedKey>
        </View>
      )}
    </View>
  );
  return (
    <View style={styles.hero}>
      <View style={styles.panel}>
        <View style={[styles.top, beside && styles.topBeside]}>
          {figures}
          {week && children && <View style={beside ? styles.weekBeside : styles.weekUnder}>{children}</View>}
        </View>
        {!week && !!children && !!onToggleCalendar && (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={calendarAction}
              accessibilityState={{ expanded: calendarOpen }}
              onPressIn={() => setWarm(true)}
              onPress={() => {
                haptics.tap();
                onToggleCalendar?.();
              }}
              style={withPressed(styles.calendarToggle)}
            >
              <Text style={styles.toggleText}>{calendarAction}</Text>
              <FoldChevron open={calendarOpen} size={15} color={theme.colors.link} />
            </Pressable>
            <Collapsible open={calendarOpen} warm={warm} estimate={300}>
              {() => <View style={styles.calendar}>{children}</View>}
            </Collapsible>
          </>
        )}
        {footer ? footer(insights) : <View style={styles.foot}>{insights}</View>}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hero: { marginHorizontal: SCREEN.gutter, marginTop: theme.layout.screenTopGap },
    // Straight on the page, like Home's ring and You's total: no tile behind it.
    panel: { paddingTop: 8, paddingBottom: 2 },
    top: { flexDirection: 'column' },
    topBeside: { flexDirection: 'row', alignItems: 'flex-start', columnGap: 12 },
    figures: { minWidth: 0 },
    figuresBeside: { flex: 1 },
    kicker: { ...FIGURE_LABEL, textAlign: 'left' },
    figure: {
      ...FIGURE,
      fontFamily: theme.font.body,
      fontSize: 34,
      lineHeight: 42,
      letterSpacing: -0.8,
      textAlign: 'left',
    },
    changeText: { ...FIGURE_SUB, textAlign: 'left' },
    changeAmount: { fontFamily: theme.font.bodyBold, fontVariant: ['tabular-nums'] },
    average: { marginTop: 6, alignItems: 'flex-start' },
    // About half the width: seven capsules a little over the width of one each.
    weekBeside: { width: '50%', maxWidth: 220 },
    weekUnder: { marginTop: 12 },
    calendar: { paddingBottom: 6 },
    calendarToggle: {
      alignSelf: 'flex-start',
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    toggleText: { ...LINK, flexShrink: 1 },
    foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginTop: 4 },
    insights: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2 },
    insightsText: LINK,
  })
);
