import { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { SECTION_GAP, SECTION_TITLE } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { timing } from '@/lib/animation';
import { DURATIONS } from '@/lib/motionTimings';
import { dayMonth } from '@/lib/dateLabels';
import { formatMoneyExact } from '@/lib/money';
import { haptics } from '@/lib/haptics';
import { themedStyles } from '@/theme/themedStyles';

const HEIGHT = 48;

/**
 * A budget's month as one bar for each day, taller for more spent. Tapping a day says what was spent on it. A day
 * where refunds outweighed spending draws no bar and says what came back.
 */
export function BudgetDays({
  periodMonth,
  days,
  color,
  today,
  currency,
}: {
  periodMonth: string;
  /** What each day added (a refund takes away); days with nothing are left out. */
  days: { date: string; amount: number }[];
  color: string;
  today: string;
  currency: string;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const reduce = useReduceMotion();
  const rise = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    rise.value = reduce ? 1 : withTiming(1, timing(DURATIONS.grow));
  }, [reduce, rise]);
  const rising = useAnimatedStyle(() => ({ transform: [{ scaleY: rise.value }] }));
  const [year, month] = periodMonth.split('-').map(Number);
  const length = new Date(year, month, 0).getDate();
  const byDate = new Map(days.map((d) => [d.date, d.amount]));
  const most = Math.max(1, ...days.map((d) => d.amount));
  const spendingDays = days.filter((d) => d.amount > 0).length;
  const all = Array.from({ length }, (_, i) => `${periodMonth}-${String(i + 1).padStart(2, '0')}`);
  const said = (date: string) => {
    const amount = byDate.get(date) ?? 0;
    if (date > today) return `${dayMonth(date)} · not yet`;
    if (amount < 0) return `${dayMonth(date)} · ${formatMoneyExact(-amount, currency)} refunded`;
    return `${dayMonth(date)} · ${amount ? formatMoneyExact(amount, currency) : 'nothing spent'}`;
  };
  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.heading} accessibilityRole="header">
          Day by day
        </Text>
        <Text style={styles.note} accessibilityLiveRegion="polite">
          {picked ? said(picked) : `${spendingDays} spending ${spendingDays === 1 ? 'day' : 'days'}`}
        </Text>
      </View>
      <Animated.View style={[styles.bars, rising]}>
        {all.map((date) => {
          const amount = byDate.get(date) ?? 0;
          return (
            <Pressable
              key={date}
              style={styles.day}
              onPress={() => {
                haptics.tap();
                setPicked(date);
              }}
              accessible={amount !== 0}
              accessibilityRole="button"
              accessibilityLabel={said(date)}
            >
              <View
                style={[
                  styles.bar,
                  amount > 0
                    ? {
                        height: Math.max(4, (amount / most) * HEIGHT),
                        backgroundColor: date === today ? theme.colors.today : color,
                      }
                    : styles.none,
                  picked !== null && picked !== date && styles.other,
                ]}
              />
            </Pressable>
          );
        })}
      </Animated.View>
      <View style={styles.axis}>
        <Text style={styles.axisText}>{dayMonth(all[0])}</Text>
        <Text style={styles.axisText}>Tap a bar</Text>
        <Text style={styles.axisText}>{dayMonth(all[all.length - 1])}</Text>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    head: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: 8,
      marginTop: SECTION_GAP.top,
      marginBottom: 12,
    },
    heading: SECTION_TITLE,
    note: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    bars: { flexDirection: 'row', alignItems: 'flex-end', height: HEIGHT, transformOrigin: 'bottom' },
    day: { flex: 1, height: HEIGHT, justifyContent: 'flex-end', alignItems: 'center' },
    bar: { width: 3, borderRadius: 1.5 },
    none: { height: 3, backgroundColor: theme.colors.inkOff },
    other: { opacity: 0.35 },
    axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, marginBottom: 6 },
    axisText: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
  })
);
