import { useEffect, useRef, useState } from 'react';
import { View, Pressable, ScrollView, ScrollViewInstance, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSwipeDrag } from '@/hooks/useSwipeDrag';
import { Text } from '@/components/Text';
import { AccentRule } from '@/components/AccentRule';
import { ChoiceRow } from '@/components/ChoiceRow';
import { ModalSheet } from '@/components/ModalSheet';
import { theme } from '@/constants/theme';
import { getSpendByMonth } from '@/db/reports';
import { compactMoney } from '@/lib/compactMoney';
import { longMonth, shortMonth } from '@/lib/dateLabels';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';

const MODES = [
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
] as const;

interface PickedPeriod {
  kind: 'month' | 'year';
  year: number;
  /** 0-11; ignored for a year. */
  month: number;
}

const iso = (year: number, month: number, day = 1) =>
  `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
/** Four cells share the row: an amount larger than this would break in the middle. */
const AMOUNT_FONT_SCALE = 1.5;
/** How much of the year before the chosen one stays in view, so the row still reads as scrollable. */
const YEAR_PEEK = 40;
/** The gap between year chips. */
const YEAR_GAP = 8;
/** Years to come that get a chip each, when an entry is dated ahead. */
const YEARS_AHEAD = 5;
/** The same the other way: an entry dated further back keeps its own year, without the ones between. */
const YEARS_BACK = 30;
const monthKey = (year: number, month: number) => iso(year, month).slice(0, 7);

/**
 * The period picker, one sheet for Home and Activity: Month | Year (Year only where the screen has a year
 * view), the years as chips, the twelve months in a grid with what each cost, and a button back to now.
 * Future months (past `lastDay`), and months before the first entry, are faded and can't be picked. One tap picks and closes.
 * `weeks` adds the shown month's weeks as chips (Activity's week view).
 */
export function PeriodPicker({
  visible,
  onClose,
  today,
  lastDay,
  selected,
  allowYear = false,
  onPickMonth,
  onPickYear,
  onCurrent,
  weeks,
}: {
  visible: boolean;
  onClose: () => void;
  today: Date;
  /** YYYY-MM-DD of an entry dated ahead (Activity): months and weeks up to it can be picked too. */
  lastDay?: string;
  selected: PickedPeriod;
  allowYear?: boolean;
  onPickMonth: (year: number, month: number) => void;
  onPickYear?: (year: number) => void;
  /** "This month" / "This year". */
  onCurrent: (kind: 'month' | 'year') => void;
  weeks?: {
    /** "October" */
    monthLabel: string;
    ranges: { start: string; end: string }[];
    /** The week being viewed, if the week view is on. */
    index: number | null;
    onPick: (start: string) => void;
  };
}) {
  const { hideAmounts } = usePrivacy();
  const [mode, setMode] = useState<'month' | 'year'>(selected.kind);
  const [year, setYear] = useState(selected.year);
  const yearsRef = useRef<ScrollViewInstance>(null);
  /** How wide a year chip is (they all show four digits), so a swipe can bring the new one into view. */
  const yearWidth = useRef(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [snapshot, setSpend] = useState<{
    byMonth: Map<string, number>;
    firstMonth: string | null;
    hideAmounts: boolean;
  } | null>(null);
  const spend = snapshot?.hideAmounts === hideAmounts ? snapshot : null;

  useEffect(() => {
    if (!visible) return;
    setMode(allowYear ? selected.kind : 'month');
    setYear(selected.year);
  }, [visible, selected.kind, selected.year, allowYear]);

  useEffect(() => {
    if (!visible) return;
    setSpend(null);
    setLoadFailed(false);
    let alive = true;
    getSpendByMonth(hideAmounts)
      .then((s) => alive && setSpend({ ...s, hideAmounts }))
      .catch(() => alive && setLoadFailed(true));
    return () => {
      alive = false;
    };
  }, [visible, hideAmounts, retry]);

  const thisYear = today.getFullYear();
  const thisMonth = today.getMonth();
  const firstYear = spend?.firstMonth ? Number(spend.firstMonth.slice(0, 4)) : thisYear;
  const todayIso = iso(thisYear, thisMonth, today.getDate());
  const last = lastDay && lastDay > todayIso ? lastDay : todayIso;
  const lastYear = Number(last.slice(0, 4));
  const years: number[] = [];
  for (
    let y = Math.max(Math.min(firstYear, selected.year, thisYear), thisYear - YEARS_BACK);
    y <= Math.min(lastYear, thisYear + YEARS_AHEAD);
    y++
  )
    years.push(y);
  // An entry dated far off (usually a typo) keeps its own year, without a chip for every year on the way.
  for (const y of [firstYear, selected.year, lastYear]) if (!years.includes(y)) years.push(y);
  years.sort((a, b) => a - b);

  const yearTotal = (y: number) => {
    let t = 0;
    for (let m = 0; m < 12; m++) t += spend?.byMonth.get(monthKey(y, m)) ?? 0;
    return t;
  };
  // A sideways drag on the months turns the year, through the same years the chips offer.
  const at = years.indexOf(year);
  const swipe = useSwipeDrag(
    (dir) => {
      setYear(years[at + dir]);
      const x = (at + dir) * (yearWidth.current + YEAR_GAP);
      yearsRef.current?.scrollTo({ x: Math.max(0, x - YEAR_PEEK), animated: false });
    },
    at >= 0 && at < years.length - 1,
    at > 0,
    `${visible}:${mode}`
  );
  const pick = (fn: () => void) => {
    haptics.tap();
    fn();
  };

  return (
    <ModalSheet
      size="compact"
      visible={visible}
      onClose={onClose}
      title={allowYear ? 'Pick a period' : 'Jump to a month'}
      scrollable
    >
      <View style={styles.body}>
        {loadFailed && (
          <View style={styles.weeks}>
            <Text accessibilityRole="alert" style={styles.weeksLabel}>
              Couldn’t load spending totals. You can still pick a period.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setRetry((value) => value + 1)}
              style={withPressed(styles.retry)}
            >
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        )}
        {allowYear && <ChoiceRow label="Month or year" options={MODES} value={mode} onChange={setMode} />}

        {mode === 'month' ? (
          <>
            <ScrollView
              ref={yearsRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.years}
            >
              {years.map((y) => {
                const on = y === year;
                return (
                  <Pressable
                    key={y}
                    onPress={() => setYear(y)}
                    // The years run oldest first: with many of them the chosen one starts off the right edge. It is laid
                    // out again once the first year is known, so this follows it there too.
                    onLayout={
                      on
                        ? ({ nativeEvent }) => {
                            yearWidth.current = nativeEvent.layout.width;
                            yearsRef.current?.scrollTo({
                              x: Math.max(0, nativeEvent.layout.x - YEAR_PEEK),
                              animated: false,
                            });
                          }
                        : undefined
                    }
                    style={withPressed([styles.yearChip, on && styles.selected])}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${y}`}
                  >
                    <Text style={[styles.yearText, on && styles.onInk]}>{y}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Animated.View
              testID="period-swipe"
              style={[styles.grid, swipe.dragStyle]}
              {...swipe.panHandlers}
            >
              {Array.from({ length: 12 }, (_, m) => {
                const key = monthKey(year, m);
                const future = key > last.slice(0, 7);
                const isSelected =
                  selected.kind === 'month' && selected.year === year && selected.month === m;
                const beforeFirst = !!spend?.firstMonth && key < spend.firstMonth && !isSelected;
                const off = future || beforeFirst;
                const now = year === thisYear && m === thisMonth;
                const total = spend?.byMonth.get(key);
                return (
                  <Pressable
                    key={m}
                    onPress={() => pick(() => onPickMonth(year, m))}
                    disabled={off}
                    style={withPressed([styles.cell, isSelected && styles.selected, off && styles.off])}
                    accessibilityRole="button"
                    accessibilityLabel={`${longMonth(iso(year, m))} ${year}${now ? ', this month' : ''}`}
                    accessibilityValue={total ? { text: `${compactMoney(total)} spent` } : undefined}
                    accessibilityState={{ selected: isSelected, disabled: off }}
                  >
                    <Text style={[styles.cellText, isSelected && styles.onInk]}>
                      {shortMonth(iso(year, m))}
                    </Text>
                    <Text
                      style={[styles.cellSub, isSelected && styles.onInk]}
                      numberOfLines={1}
                      maxFontSizeMultiplier={AMOUNT_FONT_SCALE}
                    >
                      {future || !spend ? ' ' : total ? compactMoney(total) : '—'}
                    </Text>
                    {now && <AccentRule style={styles.now} onInk={isSelected} />}
                  </Pressable>
                );
              })}
            </Animated.View>

            {weeks && year === selected.year && (
              <View style={styles.weeks}>
                <Text style={styles.weeksLabel}>Weeks of {weeks.monthLabel}</Text>
                <View style={styles.weekRow}>
                  {weeks.ranges.map((r, i) => {
                    const on = weeks.index === i;
                    const future = r.start > last;
                    const now = todayIso >= r.start && todayIso <= r.end;
                    const label = `${Number(r.start.slice(8))}–${Number(r.end.slice(8))}`;
                    return (
                      <Pressable
                        key={r.start}
                        onPress={() => pick(() => weeks.onPick(r.start))}
                        disabled={future}
                        style={withPressed([styles.weekChip, on && styles.selected, future && styles.off])}
                        accessibilityRole="button"
                        accessibilityLabel={`Week ${i + 1} of ${weeks.ranges.length}, ${label}${now ? ', this week' : ''}`}
                        accessibilityState={{ selected: on, disabled: future }}
                      >
                        <Text style={[styles.weekText, on && styles.onInk]}>{label}</Text>
                        {now && <AccentRule style={styles.now} onInk={on} />}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </>
        ) : (
          <View style={styles.grid}>
            {years.map((y) => {
              const on = selected.kind === 'year' && selected.year === y;
              const total = yearTotal(y);
              return (
                <Pressable
                  key={y}
                  onPress={() => pick(() => onPickYear?.(y))}
                  style={withPressed([styles.yearCell, on && styles.selected])}
                  accessibilityRole="button"
                  accessibilityLabel={`${y}${y === thisYear ? ', this year' : ''}`}
                  accessibilityValue={total ? { text: `${compactMoney(total)} spent` } : undefined}
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[styles.yearCellText, on && styles.onInk]}>{y}</Text>
                  <Text
                    style={[styles.cellSub, on && styles.onInk]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={AMOUNT_FONT_SCALE}
                  >
                    {!spend ? ' ' : total ? compactMoney(total) : '—'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Pressable
          onPress={() => pick(() => onCurrent(mode))}
          style={withPressed(styles.current)}
          accessibilityRole="button"
        >
          <Text style={styles.currentText}>{mode === 'year' ? 'This year' : 'This month'}</Text>
        </Pressable>
      </View>
    </ModalSheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    body: { gap: 14, paddingBottom: 4 },
    selected: { backgroundColor: theme.colors.ink, borderColor: theme.colors.ink },
    onInk: { color: theme.colors.background },
    years: { gap: YEAR_GAP, paddingVertical: 1 },
    yearChip: {
      minHeight: 44,
      paddingVertical: 6,
      paddingHorizontal: 16,
      borderRadius: theme.radius.pill,
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    yearText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
    // Words on the page; only the chosen one is filled.
    cell: {
      width: '24%',
      flexGrow: 1,
      minHeight: 50,
      // Keeps the rule under the month clear of the amount when large text makes the cell taller.
      paddingVertical: 8,
      borderRadius: theme.radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    off: { opacity: theme.opacity.limit },
    cellText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    cellSub: {
      fontFamily: theme.font.body,
      fontSize: 11,
      color: theme.colors.textSecondary,
      marginTop: 1,
    },
    now: { position: 'absolute', bottom: 3, alignSelf: 'center' },
    yearCell: {
      width: '31%',
      flexGrow: 1,
      minHeight: 58,
      paddingVertical: 8,
      borderRadius: theme.radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    yearCellText: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    weeks: { gap: 8 },
    weeksLabel: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textSecondary },
    weekRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    weekChip: {
      minHeight: 44,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    weekText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    retry: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
    retryText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    current: {
      minHeight: 48,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    currentText: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.textPrimary },
  })
);
