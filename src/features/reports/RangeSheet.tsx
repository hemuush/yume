import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { SwipeView } from '@/components/SwipeView';
import Feather from '@expo/vector-icons/Feather';
import { ModalSheet } from '@/components/ModalSheet';
import { tile } from '@/components/screenStyles';
import { PrimaryButton } from '@/components/PrimaryButton';
import { theme } from '@/constants/theme';
import { SECTION_TITLE } from '@/constants/textStyles';
import { AccentDot } from '@/components/AccentDot';
import { haptics } from '@/lib/haptics';
import { gridRows } from '@/lib/gridRows';
import { toLocalIsoDate, addMonthsToIsoDate, addDaysToIsoDate } from '@/lib/date';
import { customRangeLabel, financialYearOf, financialYearRange } from '@/lib/period';
import type { DateRange } from '@/types';
import { dayMonthYear, longMonthYear } from '@/lib/dateLabels';
import { withPressed } from '@/lib/pressed';
import { FIRST_FILL } from '@/lib/color';
import { themedStyles } from '@/theme/themedStyles';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** The quick picks, worked out from today. */
export function rangeQuickPicks(today: string): { label: string; range: DateRange }[] {
  const thisMonth = `${today.slice(0, 7)}-01`;
  const fy = financialYearOf(today);
  const asRange = ({ start, end }: DateRange) => ({ start, end });
  return [
    { label: 'Last 30 days', range: { start: addDaysToIsoDate(today, -29), end: today } },
    {
      label: 'Last 3 months',
      range: { start: addMonthsToIsoDate(thisMonth, -3), end: addDaysToIsoDate(thisMonth, -1) },
    },
    { label: `FY ${fy}–${String((fy + 1) % 100).padStart(2, '0')}`, range: asRange(financialYearRange(fy)) },
    {
      label: `FY ${fy - 1}–${String(fy % 100).padStart(2, '0')}`,
      range: asRange(financialYearRange(fy - 1)),
    },
  ];
}

/**
 * Reports' "Custom": any range (a trip, last 30 days, a tax year). Quick picks on top, then a month calendar:
 * first tap is the start, second the end (swapped if backwards). Nothing after today can be picked.
 */
export function RangeSheet({
  visible,
  initial,
  onClose,
  onApply,
}: {
  visible: boolean;
  initial: DateRange;
  onClose: () => void;
  onApply: (range: DateRange) => void;
}) {
  const today = toLocalIsoDate(new Date());
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState<string | null>(initial.end);
  const [viewMonth, setViewMonth] = useState(() => (initial.end > today ? today : initial.end).slice(0, 7));

  // Re-seed each time the sheet opens, from whatever Reports is showing.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setStart(initial.start);
      setEnd(initial.end);
      setViewMonth((initial.end > today ? today : initial.end).slice(0, 7));
    }
  }

  const picks = rangeQuickPicks(today);
  const tapDay = (iso: string) => {
    haptics.tap();
    if (end !== null) {
      // A finished range: this tap starts a new one.
      setStart(iso);
      setEnd(null);
    } else if (iso < start) {
      // The second tap landed before the first: they swap.
      setEnd(start);
      setStart(iso);
    } else {
      setEnd(iso);
    }
  };

  const [y, m] = viewMonth.split('-').map(Number);
  const days = Array.from(
    { length: new Date(y, m, 0).getDate() },
    (_, i) => `${viewMonth}-${String(i + 1).padStart(2, '0')}`
  );
  const weeks = gridRows(days, new Date(y, m - 1, 1).getDay(), 7);
  const canNext = viewMonth < today.slice(0, 7);
  const stepMonth = (by: number) => setViewMonth(addMonthsToIsoDate(`${viewMonth}-01`, by).slice(0, 7));
  const monthTitle = longMonthYear(`${viewMonth}-01`);

  const range = end ? { start, end } : null;
  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Pick a range"
      scrollable
      footer={
        <PrimaryButton
          title={range ? `Show ${customRangeLabel(range)}` : 'Tap the last day'}
          disabled={!range}
          onPress={() => {
            if (!range) return;
            haptics.confirm();
            onApply(range);
          }}
        />
      }
    >
      <View style={styles.picks}>
        {picks.map((p) => {
          const on = range?.start === p.range.start && range?.end === p.range.end;
          return (
            <Pressable
              key={p.label}
              onPress={() => {
                haptics.tap();
                setStart(p.range.start);
                setEnd(p.range.end);
                setViewMonth((p.range.end > today ? today : p.range.end).slice(0, 7));
              }}
              style={withPressed([styles.pick, on && styles.pickOn])}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.pickText, on && styles.pickTextOn]}>{p.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.instruction} accessibilityLiveRegion="polite">
        {end ? 'Choose a start day, then an end day.' : `Start: ${dayMonthYear(start)}. Choose an end day.`}
      </Text>
      <View style={styles.calendar}>
        <View style={styles.header}>
          <Pressable
            onPress={() => stepMonth(-1)}
            hitSlop={10}
            style={withPressed(styles.navBtn)}
            accessibilityRole="button"
            accessibilityLabel="Previous month"
          >
            <Feather name="chevron-left" size={18} color={theme.colors.textSecondary} />
          </Pressable>
          <Text style={styles.monthLabel} accessibilityLiveRegion="polite">
            {monthTitle}
          </Text>
          <Pressable
            onPress={() => canNext && stepMonth(1)}
            disabled={!canNext}
            accessibilityState={{ disabled: !canNext }}
            hitSlop={10}
            style={withPressed([styles.navBtn, !canNext && { opacity: theme.opacity.limit }])}
            accessibilityRole="button"
            accessibilityLabel="Next month"
          >
            <Feather name="chevron-right" size={18} color={theme.colors.textSecondary} />
          </Pressable>
        </View>

        {/* A sideways drag on the grid turns the month, like the arrows. */}
        <SwipeView testID="range-swipe" onStep={stepMonth} canStepForward={canNext}>
          <View
            style={styles.row}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {WEEKDAYS.map((w, i) => (
              <Text key={i} style={[styles.slot, styles.weekday]}>
                {w}
              </Text>
            ))}
          </View>
          {weeks.map((week, r) => (
            <View key={r} style={styles.row}>
              {week.map((iso, c) => {
                if (iso === null) return <View key={`blank-${c}`} style={styles.slot} />;
                const future = iso > today;
                const isEnd = iso === start || iso === end;
                const inside = !!end && iso > start && iso < end;
                return (
                  <Pressable
                    key={iso}
                    style={withPressed([
                      styles.slot,
                      styles.cell,
                      inside && { backgroundColor: theme.colors.primaryTint },
                    ])}
                    disabled={future}
                    onPress={() => tapDay(iso)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isEnd || inside, disabled: future }}
                    accessibilityLabel={dayMonthYear(iso)}
                    accessibilityHint={end ? 'Sets the start of a new range' : 'Sets the end of the range'}
                    testID={`range-day-${iso}`}
                  >
                    <View style={[styles.day, isEnd && { backgroundColor: theme.colors.picked }]}>
                      <Text
                        style={[
                          styles.dayText,
                          future && styles.dayTextDisabled,
                          iso === today && styles.dayTextToday,
                          isEnd && styles.dayTextEnd,
                        ]}
                      >
                        {Number(iso.slice(8))}
                      </Text>
                      {iso === today && <AccentDot style={styles.today} onPicked={isEnd} />}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </SwipeView>
      </View>
    </ModalSheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    instruction: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
      marginBottom: 12,
    },
    picks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 14 },
    pick: {
      paddingHorizontal: 14,
      minHeight: 44,
      justifyContent: 'center',
      paddingVertical: 8,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surface,
    },
    pickText: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textPrimary },
    pickOn: { backgroundColor: theme.colors.picked },
    pickTextOn: { fontFamily: theme.font.bodyMedium, color: theme.colors.onPicked },
    calendar: { ...tile(), paddingBottom: 10 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
    navBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    monthLabel: { ...SECTION_TITLE },
    row: { flexDirection: 'row' },
    slot: { flex: 1, minWidth: 0 },
    weekday: {
      textAlign: 'center',
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      color: theme.colors.textMuted,
      marginBottom: 4,
    },
    cell: { minHeight: 44, paddingVertical: 4, alignItems: 'center', justifyContent: 'center' },
    day: {
      minWidth: 36,
      minHeight: 36,
      padding: 4,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: FIRST_FILL,
    },
    today: { position: 'absolute', bottom: 3 },
    dayTextEnd: { fontFamily: theme.font.bodyBold, color: theme.colors.onPicked },
    dayText: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textPrimary },
    dayTextToday: { fontFamily: theme.font.bodyBold },
    dayTextDisabled: { color: theme.colors.textMuted, opacity: theme.opacity.disabled },
  })
);
