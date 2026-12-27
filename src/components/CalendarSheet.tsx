import { useRef, useState } from 'react';
import { View, Pressable, Animated, StyleSheet, ScrollView, ScrollViewInstance } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { ModalSheet } from '@/components/ModalSheet';
import { theme } from '@/constants/theme';
import { FIRST_FILL } from '@/lib/color';
import { usePressScale } from '@/hooks/usePressScale';
import { haptics } from '@/lib/haptics';
import { gridRows } from '@/lib/gridRows';
import { toLocalIsoDate, addMonthsToIsoDate, addDaysToIsoDate } from '@/lib/date';
import { longDate, longMonthYear, shortMonth } from '@/lib/dateLabels';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** The month picker's cells, 1 to 12. */
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
/** One year chip's width plus the gap after it. */
const YEAR_CHIP_STEP = 64;
const YEAR_CHIP_GAP = 6;
/** How far the year list reaches either side of today, unless a min/max date limits it. */
const YEAR_SPAN = 15;

/**
 * The app's one date picker (no calendar library): month grid with ‹ ›; the month title opens a year/month
 * picker. Days outside `minDate`…`maxDate` are disabled; `quickPicks` adds Today/Yesterday. Value: YYYY-MM-DD.
 */
export function CalendarSheet({
  visible,
  value,
  minDate,
  maxDate,
  quickPicks,
  title = 'Pick a date',
  onClose,
  onPick,
  monthOnly = false,
}: {
  visible: boolean;
  value: string;
  minDate?: string;
  maxDate?: string;
  quickPicks?: boolean;
  title?: string;
  onClose: () => void;
  onPick: (isoDate: string) => void;
  /** A month choice returns its first local calendar day. */
  monthOnly?: boolean;
}) {
  const ink = theme.colors.home.selected;
  const onAccent = theme.colors.textPrimary;
  const prevBtn = usePressScale();
  const nextBtn = usePressScale();
  // The month currently on screen — starts on the selected date's month.
  const [viewMonth, setViewMonth] = useState(() => value.slice(0, 7));
  const [pickingMonth, setPickingMonth] = useState(false);
  const showMonths = monthOnly || pickingMonth;
  const yearStripRef = useRef<ScrollViewInstance>(null);

  // Re-seed the view when the sheet is reopened for a different value.
  const [seededFor, setSeededFor] = useState(value);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) setWasVisible(visible);
  if (visible && (seededFor !== value || !wasVisible)) {
    setSeededFor(value);
    setViewMonth(value.slice(0, 7));
    setPickingMonth(false);
  }

  const [y, m] = viewMonth.split('-').map(Number);
  const viewTitle = longMonthYear(`${viewMonth}-01`);
  const firstWeekday = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const today = toLocalIsoDate(new Date());
  const yesterday = addDaysToIsoDate(today, -1);
  const outOfRange = (iso: string) => (minDate ? iso < minDate : false) || (maxDate ? iso > maxDate : false);

  const days = Array.from(
    { length: daysInMonth },
    (_, i) => `${viewMonth}-${String(i + 1).padStart(2, '0')}`
  );
  const weeks = gridRows(days, firstWeekday, 7);

  const thisYear = Number(today.slice(0, 4));
  const firstYear = Math.max(minDate ? Number(minDate.slice(0, 4)) : -Infinity, thisYear - YEAR_SPAN);
  const lastYear = Math.min(maxDate ? Number(maxDate.slice(0, 4)) : Infinity, thisYear + YEAR_SPAN);
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i);
  // A whole month is only off-limits when every day of it is.
  const monthOutOfRange = (month: number) => {
    const key = `${y}-${String(month).padStart(2, '0')}`;
    return (minDate ? `${key}-31` < minDate : false) || (maxDate ? `${key}-01` > maxDate : false);
  };
  const monthSelected = (month: number) =>
    monthOnly ? value.slice(0, 7) === `${y}-${String(month).padStart(2, '0')}` : month === m;

  const pick = (iso: string) => {
    haptics.tap();
    onPick(iso);
    onClose();
  };
  const stepMonth = (by: number) => setViewMonth(addMonthsToIsoDate(`${viewMonth}-01`, by).slice(0, 7));
  const cannotGoBack = showMonths ? y <= firstYear : minDate != null && viewMonth <= minDate.slice(0, 7);
  const cannotGoForward = showMonths ? y >= lastYear : maxDate != null && viewMonth >= maxDate.slice(0, 7);

  return (
    <ModalSheet visible={visible} onClose={onClose} variant="center" title={title}>
      <View style={styles.calendar}>
        {quickPicks && !monthOnly && (
          <View style={styles.quickRow}>
            {[
              { iso: today, label: 'Today' },
              { iso: yesterday, label: 'Yesterday' },
            ]
              .filter((q) => !outOfRange(q.iso))
              .map((q) => (
                <Pressable
                  key={q.label}
                  onPress={() => pick(q.iso)}
                  style={withPressed([
                    styles.quick,
                    value === q.iso && { backgroundColor: ink, borderColor: ink },
                  ])}
                  accessibilityRole="button"
                  accessibilityState={{ selected: value === q.iso }}
                >
                  <Text style={[styles.quickText, value === q.iso && { color: onAccent }]}>{q.label}</Text>
                </Pressable>
              ))}
          </View>
        )}

        <View style={styles.header}>
          <AnimatedPressable
            onPress={() => (showMonths ? setViewMonth(`${y - 1}-${viewMonth.slice(5)}`) : stepMonth(-1))}
            disabled={cannotGoBack}
            onPressIn={prevBtn.onPressIn}
            onPressOut={prevBtn.onPressOut}
            hitSlop={10}
            style={[styles.navBtn, cannotGoBack && styles.atLimit, prevBtn.animatedStyle]}
            accessibilityRole="button"
            accessibilityLabel={showMonths ? 'Previous year' : 'Previous month'}
            accessibilityState={{ disabled: cannotGoBack }}
          >
            <Feather name="chevron-left" size={20} color={theme.colors.ink} />
          </AnimatedPressable>
          {monthOnly ? (
            <Text style={styles.monthLabel}>{y}</Text>
          ) : (
            <Pressable
              onPress={() => {
                haptics.tap();
                setPickingMonth((v) => !v);
              }}
              style={withPressed(styles.titleBtn)}
              accessibilityRole="button"
              accessibilityLabel={pickingMonth ? 'Back to the days' : `${viewTitle}. Pick a month and year`}
            >
              <Text style={styles.monthLabel}>{pickingMonth ? String(y) : viewTitle}</Text>
              <Feather
                name={pickingMonth ? 'chevron-up' : 'chevron-down'}
                size={15}
                color={theme.colors.ink}
              />
            </Pressable>
          )}
          <AnimatedPressable
            onPress={() => (showMonths ? setViewMonth(`${y + 1}-${viewMonth.slice(5)}`) : stepMonth(1))}
            disabled={cannotGoForward}
            onPressIn={nextBtn.onPressIn}
            onPressOut={nextBtn.onPressOut}
            hitSlop={10}
            style={[styles.navBtn, cannotGoForward && styles.atLimit, nextBtn.animatedStyle]}
            accessibilityRole="button"
            accessibilityLabel={showMonths ? 'Next year' : 'Next month'}
            accessibilityState={{ disabled: cannotGoForward }}
          >
            <Feather name="chevron-right" size={20} color={theme.colors.ink} />
          </AnimatedPressable>
        </View>

        {showMonths ? (
          <>
            <ScrollView
              ref={yearStripRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.yearStrip}
              // Opens scrolled so the year on screen is visible, not the oldest
              // one — scrolled once it's laid out, which works on Android too.
              onLayout={() =>
                yearStripRef.current?.scrollTo({
                  x: Math.max(0, (y - firstYear - 2) * YEAR_CHIP_STEP),
                  animated: false,
                })
              }
            >
              {years.map((year) => (
                <Pressable
                  key={year}
                  onPress={() => setViewMonth(`${year}-${viewMonth.slice(5)}`)}
                  style={withPressed([
                    styles.yearChip,
                    year === y && { backgroundColor: ink, borderColor: ink },
                  ])}
                  accessibilityRole="button"
                  accessibilityState={{ selected: year === y }}
                >
                  <Text style={[styles.yearText, year === y && { color: onAccent }]}>{year}</Text>
                </Pressable>
              ))}
            </ScrollView>
            {gridRows(MONTHS, 0, 3).map((row, r) => (
              <View key={r} style={styles.row}>
                {row.map((month) => {
                  if (month === null) return null;
                  const first = `${y}-${String(month).padStart(2, '0')}-01`;
                  return (
                    <Pressable
                      key={month}
                      disabled={monthOutOfRange(month)}
                      onPress={() => {
                        if (monthOnly) {
                          pick(minDate && minDate > first ? minDate : first);
                          return;
                        }
                        haptics.tap();
                        setViewMonth(first.slice(0, 7));
                        setPickingMonth(false);
                      }}
                      style={withPressed([
                        styles.monthCell,
                        monthSelected(month) && { backgroundColor: ink },
                      ])}
                      accessibilityRole="button"
                      accessibilityLabel={longMonthYear(first)}
                      accessibilityState={{
                        selected: monthSelected(month),
                        disabled: monthOutOfRange(month),
                      }}
                    >
                      <Text
                        style={[
                          styles.monthCellText,
                          monthOutOfRange(month) && styles.dayTextDisabled,
                          monthSelected(month) && { color: onAccent },
                        ]}
                      >
                        {shortMonth(first)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </>
        ) : (
          <>
            <View style={styles.row}>
              {WEEKDAYS.map((w, i) => (
                <Text key={i} style={[styles.slot, styles.weekday]}>
                  {w}
                </Text>
              ))}
            </View>
            {weeks.map((week, r) => (
              <View key={r} style={styles.row}>
                {week.map((iso, c) =>
                  iso === null ? (
                    <View key={`blank-${c}`} style={styles.slot} />
                  ) : (
                    <DayCell
                      key={iso}
                      iso={iso}
                      disabled={outOfRange(iso)}
                      isToday={iso === today}
                      selected={iso === value}
                      accent={ink}
                      onAccent={onAccent}
                      onPress={() => pick(iso)}
                    />
                  )
                )}
              </View>
            ))}
          </>
        )}
      </View>
    </ModalSheet>
  );
}

function DayCell({
  iso,
  disabled,
  isToday,
  selected,
  accent,
  onAccent,
  onPress,
}: {
  iso: string;
  disabled: boolean;
  isToday: boolean;
  selected: boolean;
  accent: string;
  onAccent: string;
  onPress: () => void;
}) {
  // Squashes just the inner circle, not the whole slot — squashing the slot
  // itself would visibly nudge its neighbours in the row.
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.88);
  return (
    <Pressable
      style={[styles.slot, styles.cell]}
      disabled={disabled}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={isToday ? `${longDate(iso)}, today` : longDate(iso)}
    >
      <Animated.View
        style={[styles.day, selected && { backgroundColor: accent, borderColor: accent }, animatedStyle]}
      >
        <Text
          style={[
            styles.dayText,
            isToday && styles.dayTextToday,
            disabled && styles.dayTextDisabled,
            selected && { color: onAccent },
          ]}
        >
          {Number(iso.slice(8))}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    calendar: { width: '100%', maxWidth: 420, alignSelf: 'center' },
    quickRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
    quick: {
      flex: 1,
      alignItems: 'center',
      minHeight: 44,
      justifyContent: 'center',
      paddingVertical: 8,
      borderRadius: theme.radius.pill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
    },
    quickText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    atLimit: { opacity: theme.opacity.limit },
    navBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    titleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 12,
      minHeight: 44,
      paddingVertical: 8,
      flexShrink: 1,
      borderRadius: theme.radius.pill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
    },
    monthLabel: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    row: { flexDirection: 'row' },
    // Every slot takes an equal share of its row — see gridRows for why.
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
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'transparent',
      backgroundColor: FIRST_FILL,
    },
    dayText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    dayTextToday: { fontFamily: theme.font.bodyBold, color: theme.colors.link },
    dayTextDisabled: { color: theme.colors.textMuted, opacity: theme.opacity.disabled },
    yearStrip: { columnGap: YEAR_CHIP_GAP, paddingBottom: 12 },
    yearChip: {
      minWidth: YEAR_CHIP_STEP - YEAR_CHIP_GAP,
      paddingHorizontal: 8,
      alignItems: 'center',
      minHeight: 44,
      justifyContent: 'center',
      paddingVertical: 8,
      borderRadius: theme.radius.pill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
    },
    yearText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
    monthCell: {
      flex: 1,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 8,
      margin: 3,
      borderRadius: theme.radius.md,
    },
    monthCellText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
  })
);
