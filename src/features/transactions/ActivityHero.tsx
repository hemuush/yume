import { useState } from 'react';
import { Collapsible } from '@/components/Collapsible';
import { View, Pressable, StyleSheet } from 'react-native';
import ReanimatedAnimated from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { SoftLight } from '@/components/SoftLight';
import { CountUpAmount } from '@/components/CountUpAmount';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { formatMoney, formatMoneyDisplay } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { usePeriodSlide } from './usePeriodSlide';
import { FoldChevron } from '@/components/FoldChevron';

/**
 * Activity's top: what was spent in the period as the screen's one large figure on the soft light, how it compares with
 * the period before, (children) the calendar or the week's columns, where the money went, and a last line with the
 * daily average and the link to Insights. Only the figures glide in. The calendar already follows the finger.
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
  ring,
}: {
  /** Beside the figure: where the money went, as a ring. */
  ring?: React.ReactNode;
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
  /** The week's daily average, drawn dotted across its columns; 0 leaves it out. */
  averageMinor?: number;
  onInsights: () => void;
  children?: React.ReactNode;
  /** Under the picture: where the money went. */
  footer?: React.ReactNode;
}) {
  const slideStyle = usePeriodSlide(periodKey, direction);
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
  return (
    <View style={styles.hero}>
      <View style={styles.summary}>
        <SoftLight />
        <View style={styles.figures}>
          <ReanimatedAnimated.View style={[styles.lead, slideStyle]}>
            <Text style={styles.kicker}>{kicker}</Text>
            <CountUpAmount
              minor={spentMinor}
              style={styles.figure}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
            />
            {change != null && change !== 0 ? (
              <Text style={styles.changeText}>
                <Text
                  style={[
                    styles.changeAmount,
                    { color: more ? theme.colors.expenseText : theme.colors.incomeText },
                  ]}
                >
                  {formatMoney(Math.abs(change))} {more ? 'more' : 'less'}
                </Text>
                {'\n'}than {compareLabel}
              </Text>
            ) : entryCount != null ? (
              <Text style={styles.changeText}>
                {entryCount} {entryCount === 1 ? 'entry' : 'entries'}
              </Text>
            ) : null}
          </ReanimatedAnimated.View>
          {ring}
        </View>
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
          <Text style={styles.toggleText}>{calendarAction}</Text>
          <FoldChevron open={calendarOpen} size={15} color={theme.colors.link} />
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
      <View style={styles.foot}>
        <Text style={styles.average}>
          {averageMinor > 0 ? `Dotted: average ${formatMoneyDisplay(averageMinor)} a day` : ''}
        </Text>
        <Pressable
          onPress={onInsights}
          hitSlop={8}
          style={withPressed(styles.insights)}
          accessibilityRole="button"
          accessibilityLabel={`${kicker}, ${formatMoney(spentMinor)}. Open insights`}
        >
          <Text style={styles.insightsText}>Insights</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hero: { marginHorizontal: SCREEN.gutter, marginTop: theme.layout.screenTopGap },
    // The light spills past this block on every side; what follows is drawn over it.
    summary: { paddingTop: 12, paddingBottom: 8 },
    figures: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    lead: { flex: 1, minWidth: 0, gap: 2 },
    kicker: { ...FIGURE_LABEL, textAlign: 'left' },
    figure: { ...FIGURE, textAlign: 'left' },
    changeText: { ...FIGURE_SUB, textAlign: 'left' },
    changeAmount: { fontFamily: theme.font.bodyBold, fontVariant: ['tabular-nums'] },
    weekChart: { marginTop: 8 },
    calendar: { paddingBottom: 6 },
    calendarToggle: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    toggleText: { flexShrink: 1, fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    average: {
      flex: 1,
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 15,
      color: theme.colors.textSecondary,
    },
    insights: { minHeight: 44, justifyContent: 'center' },
    insightsText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
  })
);
