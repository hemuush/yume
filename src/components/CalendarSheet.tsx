import { useRef, useState } from 'react';
import { SwipeView } from '@/components/SwipeView';
import { View, Pressable, Animated, StyleSheet, ScrollView, ScrollViewInstance } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { AccentDot } from '@/components/AccentDot';
import { Chip } from '@/components/Chip';
import { ModalSheet } from '@/components/ModalSheet';
import { SECTION_TITLE } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { FIRST_FILL } from '@/lib/color';
import { usePressScale } from '@/hooks/usePressScale';
import { haptics } from '@/lib/haptics';
import { gridRows } from '@/lib/gridRows';
import { toLocalIsoDate, addMonthsToIsoDate, addDaysToIsoDate } from '@/lib/date';
import { longDate, longMonthYear, shortMonth } from '@/lib/dateLabels';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import { FoldChevron } from '@/components/FoldChevron';
import { tile } from '@/components/screenStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** The month picker's cells, 1 to 12. */
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
/** One year chip's width plus the gap after it. */
const YEAR_CHIP_STEP = 68;
const YEAR_CHIP_GAP = 8;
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
}: {
  visible: boolean;
  value: string;
  minDate?: string;
  maxDate?: string;
  quickPicks?: boolean;
  title?: string;
  onClose: () => void;
  onPick: (isoDate: string) => void;
}) {
  const prevBtn = usePressScale();
  const nextBtn = usePressScale();
  // The month currently on screen — starts on the selected date's month.
  const [viewMonth, setViewMonth] = useState(() => value.slice(0, 7));
  const [pickingMonth, setPickingMonth] = useState(false);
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

  const pick = (iso: string) => {
    haptics.tap();
    onPick(iso);
    onClose();
  };
  const stepMonth = (by: number) => setViewMonth(addMonthsToIsoDate(`${viewMonth}-01`, by).slice(0, 7));
  const cannotGoBack = pickingMonth ? y <= firstYear : minDate != null && viewMonth <= minDate.slice(0, 7);
  const cannotGoForward = pickingMonth ? y >= lastYear : maxDate != null && viewMonth >= maxDate.slice(0, 7);

  return (
    <ModalSheet visible={visible} onClose={onClose} title={title}>
      <View style={styles.calendar}>
        {quickPicks && (
          <View style={styles.quickRow}>
            {[
              { iso: today, label: 'Today' },
              { iso: yesterday, label: 'Yesterday' },
            ]
              .filter((q) => !outOfRange(q.iso))
              .map((q) => (
                <Chip
                  key={q.label}
                  onTile
                  label={q.label}
                  active={value === q.iso}
                  onPress={() => pick(q.iso)}
                />
              ))}
          </View>
        )}

        <View style={styles.header}>
          <AnimatedPressable
            onPress={() => (pickingMonth ? setViewMonth(`${y - 1}-${viewMonth.slice(5)}`) : stepMonth(-1))}
            disabled={cannotGoBack}
            onPressIn={prevBtn.onPressIn}
            onPressOut={prevBtn.onPressOut}
            hitSlop={10}
            style={[styles.navBtn, cannotGoBack && styles.atLimit, prevBtn.animatedStyle]}
            accessibilityRole="button"
            accessibilityLabel={pickingMonth ? 'Previous year' : 'Previous month'}
            accessibilityState={{ disabled: cannotGoBack }}
          >
            <Feather name="chevron-left" size={20} color={theme.colors.link} />
          </AnimatedPressable>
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
            <FoldChevron open={pickingMonth} size={14} color={theme.colors.link} />
          </Pressable>
          <AnimatedPressable
            onPress={() => (pickingMonth ? setViewMonth(`${y + 1}-${viewMonth.slice(5)}`) : stepMonth(1))}
            disabled={cannotGoForward}
            onPressIn={nextBtn.onPressIn}
            onPressOut={nextBtn.onPressOut}
            hitSlop={10}
            style={[styles.navBtn, cannotGoForward && styles.atLimit, nextBtn.animatedStyle]}
            accessibilityRole="button"
            accessibilityLabel={pickingMonth ? 'Next year' : 'Next month'}
            accessibilityState={{ disabled: cannotGoForward }}
          >
            <Feather name="chevron-right" size={20} color={theme.colors.link} />
          </AnimatedPressable>
        </View>

        {/* A sideways drag on the grid turns the month (the year, in the month picker), like the chevrons. */}
        <SwipeView
          testID="calendar-swipe"
          onStep={(dir) => (pickingMonth ? setViewMonth(`${y + dir}-${viewMonth.slice(5)}`) : stepMonth(dir))}
          canStepForward={!cannotGoForward}
          canStepBack={!cannotGoBack}
          contextKey={String(pickingMonth)}
        >
          {pickingMonth ? (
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
                  <Chip
                    key={year}
                    onTile
                    label={String(year)}
                    active={year === y}
                    onPress={() => setViewMonth(`${year}-${viewMonth.slice(5)}`)}
                  />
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
                          haptics.tap();
                          setViewMonth(first.slice(0, 7));
                          setPickingMonth(false);
                        }}
                        style={withPressed([styles.monthCell, month === m && styles.picked])}
                        accessibilityRole="button"
                        accessibilityLabel={longMonthYear(first)}
                        accessibilityState={{
                          selected: month === m,
                          disabled: monthOutOfRange(month),
                        }}
                      >
                        <Text
                          style={[
                            styles.monthCellText,
                            monthOutOfRange(month) && styles.dayTextDisabled,
                            month === m && styles.onPicked,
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
              {/* Single letters over the columns: each day already says its full date. */}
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
                        onPress={() => pick(iso)}
                      />
                    )
                  )}
                </View>
              ))}
            </>
          )}
        </SwipeView>
      </View>
    </ModalSheet>
  );
}

function DayCell({
  iso,
  disabled,
  isToday,
  selected,
  onPress,
}: {
  iso: string;
  disabled: boolean;
  isToday: boolean;
  selected: boolean;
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
      <Animated.View style={[styles.day, selected && styles.picked, animatedStyle]}>
        <Text
          style={[
            styles.dayText,
            isToday && styles.dayTextToday,
            disabled && styles.dayTextDisabled,
            selected && styles.onPicked,
          ]}
        >
          {Number(iso.slice(8))}
        </Text>
        {isToday && <AccentDot style={styles.todayDot} onPicked={selected} />}
      </Animated.View>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    calendar: { ...tile(), width: '100%', maxWidth: 420, alignSelf: 'center', paddingBottom: 12 },
    quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, marginBottom: 4 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    atLimit: { opacity: theme.opacity.limit },
    navBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    titleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 4,
      minHeight: 44,
      paddingVertical: 8,
      flexShrink: 1,
    },
    monthLabel: { ...SECTION_TITLE, flexShrink: 1, textAlign: 'center' },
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
      backgroundColor: FIRST_FILL,
    },
    // The picked day or month: a sky disc, as in Activity's calendar.
    picked: { backgroundColor: theme.colors.picked },
    onPicked: { fontFamily: theme.font.bodyBold, color: theme.colors.onPicked },
    todayDot: { position: 'absolute', bottom: 3 },
    dayText: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textPrimary },
    dayTextToday: { fontFamily: theme.font.bodyBold },
    dayTextDisabled: { color: theme.colors.textMuted, opacity: theme.opacity.disabled },
    yearStrip: { columnGap: YEAR_CHIP_GAP, paddingBottom: 12 },
    monthCell: {
      flex: 1,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 8,
      margin: 3,
      borderRadius: theme.radius.pill,
    },
    monthCellText: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textPrimary },
  })
);
