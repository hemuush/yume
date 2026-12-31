import { ChangedGlow } from '@/components/ChangedGlow';
import Animated from 'react-native-reanimated';
import { ROW_EXIT, ROW_LAYOUT } from '@/lib/animation';
import { memo } from 'react';
import { View, Pressable, StyleSheet, Animated as CoreAnimated } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { CategoryIcon } from '@/components/CategoryIcon';
import { theme } from '@/constants/theme';
import { formatMoneyExact } from '@/lib/money';
import { hexToRgba } from '@/lib/color';
import { BUDGET_PACE_LABEL } from '@/lib/pace';
import { categorySentence } from '@/lib/categoryLabel';
import { usePressScale } from '@/hooks/usePressScale';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/theme/ink';
import { useToday } from '@/hooks/useToday';
import { monthDayInfo } from './budgetsOverview';
import { AMOUNT_WIDTH, budgetState, stateColor, stateTint } from './budgetRowState';
import { RowFill } from './RowFill';
import type { BudgetProgress } from '@/db/budgets';

/** Where the line under a row's fill starts: past the category's icon. */
const LINE_START = 54;

const WORD = { over: 'over', ahead: 'left · fast', ok: 'left' } as const;

/**
 * One budget as a row: its icon, name and what was spent of the limit, with what is left (or over) at the end. The
 * row fills as the limit is used, and a line marks where an even spend would be today. Over is a pale red row
 * with a mark on the icon.
 */
export const BudgetTile = memo(function BudgetTile({
  progress,
  index = 0,
  showParent,
  onOpen,
  onMore,
}: {
  progress: BudgetProgress;
  /** Its place in the list: the first has no line above it, and each fills a moment after the one before. */
  index?: number;
  showParent?: boolean;
  onOpen: (id: string) => void;
  onMore: (progress: BudgetProgress) => void;
}) {
  const today = useToday();
  const stacked = useStacked();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.975);
  const state = budgetState(progress, today);
  const over = state === 'over';
  const current = progress.budget.periodMonth === today.slice(0, 7);
  const { day, daysInMonth } = monthDayInfo(today);
  const left = formatMoneyExact(Math.abs(progress.remainingMinor));
  const spent = formatMoneyExact(progress.spentMinor);
  const caption = `${spent} of ${formatMoneyExact(progress.effectiveLimitMinor)}`;
  const label = [
    categorySentence(progress.categoryName, progress.parentName),
    caption,
    ...(state === 'ahead' ? [BUDGET_PACE_LABEL.ahead] : []),
    over ? `${left} over budget` : `${left} left`,
  ].join(', ');
  const surface = theme.colors.home.surface;
  const pct = progress.percentUsed;
  const animKey = `budget-row:${progress.budget.id}`;
  return (
    <Animated.View layout={ROW_LAYOUT} exiting={ROW_EXIT} needsOffscreenAlphaCompositing>
      <CoreAnimated.View style={animatedStyle}>
        <Pressable
          onPress={() => onOpen(progress.budget.id)}
          onLongPress={() => onMore(progress)}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          style={[styles.row, stacked && styles.rowStacked, index > 0 && styles.divider]}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint="Press and hold for more options"
        >
          <ChangedGlow
            id={`budget:${progress.budget.id}`}
            signature={`${progress.spentMinor}|${progress.effectiveLimitMinor}`}
            radius={0}
          />
          <View style={styles.area}>
            <View style={StyleSheet.absoluteFill}>
              <RowFill
                animKey={animKey}
                pct={pct}
                index={index}
                style={[styles.fill, { backgroundColor: stateTint(state) }]}
              />
            </View>
            {/* The fill fades in from the left, so the icon and name stay on plain paper. An over row is all red. */}
            {!over && (
              <LinearGradient
                pointerEvents="none"
                colors={[surface, hexToRgba(surface, 0)]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0.7, y: 0 }}
                style={StyleSheet.absoluteFill}
              />
            )}
            <View style={styles.lineClip}>
              <View style={styles.lineTrack}>
                <RowFill
                  animKey={`${animKey}:line`}
                  pct={pct}
                  index={index}
                  style={[styles.line, { backgroundColor: stateColor(state) }]}
                />
              </View>
            </View>
            {current && <View style={[styles.today, { left: `${(day / daysInMonth) * 100}%` }]} />}
            <View>
              <CategoryIcon
                name={progress.categoryIcon}
                color={progress.categoryColor}
                square={32}
                size={17}
              />
              {over && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText} maxFontSizeMultiplier={1}>
                    !
                  </Text>
                </View>
              )}
            </View>
            <View style={styles.names}>
              <View style={styles.title}>
                <Text style={styles.name}>{progress.categoryName}</Text>
                {showParent && progress.parentName && (
                  <Text style={styles.parent}>{progress.parentName}</Text>
                )}
              </View>
              <Text style={styles.caption}>{caption}</Text>
            </View>
          </View>
          <View style={[styles.end, stacked && styles.endStacked]}>
            <Text
              style={[styles.amount, over && styles.bad, state === 'ahead' && styles.ahead]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {left}
            </Text>
            <Text style={[styles.word, over && styles.bad, state === 'ahead' && styles.ahead]}>
              {WORD[state]}
            </Text>
          </View>
        </Pressable>
      </CoreAnimated.View>
    </Animated.View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'stretch', minHeight: 52 },
    rowStacked: { flexDirection: 'column' },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    area: {
      flexGrow: 1,
      flexShrink: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingLeft: 12,
      paddingVertical: 8,
    },
    fill: { height: '100%' },
    lineClip: { position: 'absolute', left: LINE_START, right: 0, bottom: 3, height: 3, overflow: 'hidden' },
    lineTrack: { position: 'absolute', left: -LINE_START, right: 0, top: 0, bottom: 0 },
    line: { height: 3, borderRadius: 2 },
    today: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: 1,
      backgroundColor: homeInk.text,
      opacity: 0.22,
    },
    badge: {
      position: 'absolute',
      top: -4,
      right: -4,
      width: 14,
      height: 14,
      borderRadius: 7,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.expenseText,
    },
    badgeText: { fontFamily: theme.font.bodyBold, fontSize: 11, lineHeight: 13, color: theme.colors.surface },
    names: { flex: 1, minWidth: 0 },
    title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
    name: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 13, color: homeInk.text },
    parent: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
    caption: { fontFamily: theme.font.body, fontSize: 11, color: homeInk.secondary },
    end: { width: AMOUNT_WIDTH, paddingRight: 12, alignItems: 'flex-end', justifyContent: 'center' },
    endStacked: { width: '100%', flexDirection: 'row', justifyContent: 'flex-end', gap: 4, paddingBottom: 8 },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    word: { fontFamily: theme.font.bodyMedium, fontSize: 11, color: homeInk.secondary },
    bad: { color: theme.colors.expenseText },
    ahead: { color: theme.colors.warnInk },
  })
);
