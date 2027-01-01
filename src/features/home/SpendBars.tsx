import { useMemo, useState } from 'react';
import { View, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { Capsule, capsuleFill } from '@/components/Capsule';
import { DASHED_LINE, DashedKey, DashedLine } from '@/components/DashedLine';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoneyDisplay } from '@/lib/money';
import { compactMoney } from '@/lib/compactMoney';
import { haptics } from '@/lib/haptics';
import { Collapsible } from '@/components/Collapsible';
import { withPressed } from '@/lib/pressed';
import { weekdayDayMonth, shortMonth, longWeekdayDayMonth, longMonth } from '@/lib/dateLabels';
import { defaultBar, monthBars, weekBars, SpendBar } from './spendBarData';
import { WorkingRow } from './WorkingRow';
import { styles as hero } from './hero.styles';
import { StatusBadge } from '@/components/StatusBadge';
import { themedStyles } from '@/theme/themedStyles';

type Range = 'week' | 'month';

/** How tall a capsule is. */
const TRACK_H = 72;
/** Seven names share the card's width: larger, "Today" would break in the middle. */
const LABEL_FONT_SCALE = 1.15;
/** A day this many times the daily goal is a one-off, not a slip: said calmly. */
const BIG_DAY_FACTOR = 4;

/** How full a capsule is: the square root keeps small days visible beside a very large one. */
function fillShare(minor: number, maxMinor: number): number {
  return minor <= 0 || maxMinor <= 0 ? 0 : Math.sqrt(minor / maxMinor);
}

function Column({
  bar,
  maxMinor,
  dateLabel,
  selected,
  onSelect,
}: {
  bar: SpendBar;
  maxMinor: number;
  dateLabel: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <Pressable
      style={withPressed(styles.col)}
      onPress={onSelect}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${dateLabel}, ${formatMoneyDisplay(bar.totalMinor)}`}
    >
      <Capsule share={fillShare(bar.totalMinor, maxMinor)} height={TRACK_H} on={selected} />
      <Text
        style={[styles.label, selected && styles.labelOn]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        maxFontSizeMultiplier={LABEL_FONT_SCALE}
      >
        {bar.label}
      </Text>
    </Pressable>
  );
}

/** The days a week of the month covers ("8–14"), up to `lastDay`; a leap February's 29th is a week of one day. */
function weekDays(index: number, lastDay: number): string {
  const from = index * 7 + 1;
  const to = Math.min(from + 6, lastDay);
  return from === to ? String(from) : `${from}–${to}`;
}

/** What the picked day was against the daily goal, in one short chip. */
function dayChip(
  spent: number,
  goal: number | null
): { text: string; tone: 'complete' | 'due' | 'neutral' } | null {
  if (spent <= 0) return { text: 'No spending', tone: 'complete' };
  if (goal == null || goal <= 0) return null;
  if (spent > goal * BIG_DAY_FACTOR) return { text: 'A big day', tone: 'due' };
  if (spent > goal) return { text: `${formatMoneyDisplay(spent - goal)} over`, tone: 'due' };
  return { text: `${formatMoneyDisplay(goal - spent)} left`, tone: 'neutral' };
}

/**
 * Home's spending week (or, in a past month, its weeks) as rounded capsules that fill with what each spent, the picked
 * one in the logo's coral; a dashed line across them marks the daily goal. The row above reads the picked day (it starts
 * on today) against the goal; tapping it, when there is a goal, opens how the allowance works.
 */
export function SpendBars({
  daily,
  today,
  periodMode: range = 'week',
  goalMinor = null,
  todaySpentMinor = null,
}: {
  daily: { date: string; totalMinor: number }[];
  today: string;
  periodMode?: Range;
  /** The daily goal, when one is set and the current period is showing. */
  goalMinor?: number | null;
  /** Today's outgoing spend, which refunds never refill: it is what today is held against the goal by. */
  todaySpentMinor?: number | null;
}) {
  const { fontScale } = useWindowDimensions();
  const [picked, setPicked] = useState<{
    range: Range;
    today: string;
    key: string;
    daily: typeof daily;
  } | null>(null);
  const [showWorking, setShowWorking] = useState(false);
  const [warmWorking, setWarmWorking] = useState(false);
  const bars = useMemo(
    () => (range === 'week' ? weekBars(daily, today) : monthBars(daily, today)),
    [daily, today, range]
  );
  const selectedKey =
    picked?.range === range &&
    picked.today === today &&
    picked.daily === daily &&
    bars.some((b) => b.key === picked.key)
      ? picked.key
      : defaultBar(bars).key;
  const goal = range === 'week' ? goalMinor : null;
  const maxMinor = Math.max(0, goal ?? 0, ...bars.map((b) => b.totalMinor));
  // With no day past the goal the line runs along the very top: kept inside the capsules' height.
  const goalH =
    goal != null && goal > 0
      ? Math.min(capsuleFill(fillShare(goal, maxMinor), TRACK_H), TRACK_H - DASHED_LINE)
      : null;
  const selectedIndex = bars.findIndex((bar) => bar.key === selectedKey);
  const selectedBar = bars[selectedIndex];
  const isToday = range === 'week' && selectedKey === today;
  // Today is held to the goal by what went out (refunds never refill it); other days by their own total.
  const selectedSpent = isToday && todaySpentMinor != null ? todaySpentMinor : (selectedBar?.totalMinor ?? 0);
  const chip = range === 'week' ? dayChip(selectedSpent, goal) : null;
  const title =
    range === 'week'
      ? isToday
        ? 'Today'
        : weekdayDayMonth(selectedKey)
      : `Week ${selectedIndex + 1} · ${weekDays(selectedIndex, Number(today.slice(8, 10)))} ${shortMonth(today)}`;
  const explains = goal != null && isToday;
  const spokenDay = [title, formatMoneyDisplay(selectedSpent), chip?.text].filter(Boolean).join(', ');
  const dayRow = (
    <View style={styles.dayRow}>
      <View style={styles.dayFigure}>
        <Text style={styles.dayTitle}>{title}</Text>
        <Text style={styles.dayAmount}>{formatMoneyDisplay(selectedSpent)}</Text>
      </View>
      {chip && <StatusBadge label={chip.text} tone={chip.tone} />}
    </View>
  );
  return (
    <View>
      <View style={styles.head}>
        {explains ? (
          <Pressable
            style={withPressed(styles.headMain)}
            onPressIn={() => setWarmWorking(true)}
            onPress={() => {
              haptics.tap();
              setShowWorking((v) => !v);
            }}
            accessibilityRole="button"
            accessibilityLabel="How today’s allowance is calculated"
            accessibilityValue={{ text: spokenDay }}
            accessibilityState={{ expanded: showWorking }}
          >
            {dayRow}
          </Pressable>
        ) : (
          <View style={styles.headMain} accessible accessibilityLabel={spokenDay}>
            {dayRow}
          </View>
        )}
      </View>
      {/* Opens by its own height, so the bars move with it and never cross it. */}
      <Collapsible open={showWorking && explains && goal != null} warm={warmWorking} estimate={130}>
        {() =>
          goal != null && (
            <View style={hero.working}>
              <WorkingRow label="Daily goal" value={formatMoneyDisplay(goal)} />
              <WorkingRow label="Expenses today" value={formatMoneyDisplay(selectedSpent)} />
              <Text style={styles.note}>
                Refunds and income don’t refill your daily goal. Transfers are excluded.
              </Text>
            </View>
          )
        }
      </Collapsible>
      <View
        style={[styles.bars, { height: TRACK_H + 28 * Math.min(LABEL_FONT_SCALE, Math.max(1, fontScale)) }]}
      >
        {bars.map((b, i) => (
          <Column
            key={`${range}:${b.key}`}
            bar={b}
            selected={b.key === selectedKey}
            onSelect={() => {
              if (b.key === selectedKey) return;
              haptics.tap();
              setPicked({ range, today, key: b.key, daily });
            }}
            maxMinor={maxMinor}
            dateLabel={range === 'week' ? longWeekdayDayMonth(b.key) : `Week ${i + 1} of ${longMonth(today)}`}
          />
        ))}
        {goalH != null && (
          <View
            testID="goal-line"
            pointerEvents="none"
            style={[styles.goalLine, { top: TRACK_H - goalH - DASHED_LINE / 2 }]}
          >
            <DashedLine />
          </View>
        )}
      </View>
      {goal != null && (
        <View
          style={styles.goalKey}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <DashedKey>{`Daily goal ${compactMoney(goal)}`}</DashedKey>
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    head: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 8,
    },
    headMain: { flexGrow: 1, flexShrink: 1, minHeight: 44, justifyContent: 'center' },
    dayRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 8,
      rowGap: 4,
    },
    dayFigure: { flexShrink: 1, gap: 2 },
    dayTitle: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
    },
    dayAmount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 17,
      lineHeight: 22,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    note: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textMuted,
      paddingBottom: 6,
    },
    bars: { flexDirection: 'row', columnGap: 4, marginTop: 12 },
    col: { flex: 1, minWidth: 0, alignItems: 'center', rowGap: 8 },
    goalLine: { position: 'absolute', left: 0, right: 0, height: DASHED_LINE },
    label: {
      alignSelf: 'stretch',
      textAlign: 'center',
      minHeight: 18,
      lineHeight: 15,
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      color: theme.colors.textMuted,
    },
    labelOn: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    goalKey: { paddingTop: 2, paddingBottom: 12 },
  })
);
