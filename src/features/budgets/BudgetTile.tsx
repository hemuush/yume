import { ChangedGlow } from '@/components/ChangedGlow';
import Animated from 'react-native-reanimated';
import { ROW_EXIT, ROW_LAYOUT } from '@/lib/animation';
import { memo } from 'react';
import { View, Pressable, StyleSheet, Animated as CoreAnimated } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { CategoryIcon } from '@/components/CategoryIcon';
import { theme } from '@/constants/theme';
import { formatMoneyExact } from '@/lib/money';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { BUDGET_PACE_LABEL } from '@/lib/pace';
import { categorySentence } from '@/lib/categoryLabel';
import { usePressScale } from '@/hooks/usePressScale';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { useToday } from '@/hooks/useToday';
import { monthDayInfo } from './budgetsOverview';
import { ProgressRule } from '@/features/shared/ProgressRule';
import { ROW_GAP, ROW_TEXT } from '@/components/rowMetrics';
import { budgetState, stateBar } from './budgetRowState';
import type { BudgetProgress } from '@/db/budgets';

const WORD = { over: 'over', ahead: 'left · fast', ok: 'left' } as const;

/**
 * One budget as a row: its badge, name and what was spent of the limit, with what is left (or over) at the end. The
 * bar under it is its progress: it fills as the limit is used, and a coral tick marks where an even spend would be
 * today.
 */
export const BudgetTile = memo(function BudgetTile({
  progress,
  index = 0,
  showParent,
  onOpen,
  onMore,
}: {
  progress: BudgetProgress;
  /** Its place in the list: each fills a moment after the one before. */
  index?: number;
  showParent?: boolean;
  onOpen: (id: string) => void;
  onMore: (progress: BudgetProgress) => void;
}) {
  const today = useToday();
  const stacked = useStacked();
  const { accent } = useAccent();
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
  return (
    <Animated.View layout={ROW_LAYOUT} exiting={ROW_EXIT} needsOffscreenAlphaCompositing>
      <CoreAnimated.View style={animatedStyle}>
        <Pressable
          onPress={() => onOpen(progress.budget.id)}
          onLongPress={() => onMore(progress)}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          style={styles.row}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint="Press and hold for more options"
        >
          <ChangedGlow
            id={`budget:${progress.budget.id}`}
            signature={`${progress.spentMinor}|${progress.effectiveLimitMinor}`}
          />
          <View style={[styles.body, stacked && styles.bodyStacked]}>
            <View style={styles.lead}>
              <CategoryIcon name={progress.categoryIcon} color={progress.categoryColor} />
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
            <Text
              style={[
                styles.end,
                stacked && styles.endStacked,
                over && styles.bad,
                state === 'ahead' && styles.ahead,
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              <Text style={[styles.amount, over && styles.bad, state === 'ahead' && styles.ahead]}>
                {left}
              </Text>{' '}
              <Text>{WORD[state]}</Text>
            </Text>
          </View>
          <ProgressRule
            animKey={`budget-row:${progress.budget.id}`}
            pct={progress.percentUsed}
            index={index}
            color={stateBar(state)}
            today={current ? (day / daysInMonth) * 100 : undefined}
            style={styles.rule}
          />
        </Pressable>
        <Pressable
          onPress={() => onMore(progress)}
          style={withPressedTint(accent, styles.more)}
          accessibilityRole="button"
          accessibilityLabel={`More options for ${categorySentence(progress.categoryName, progress.parentName)} budget`}
        >
          <Feather name="more-horizontal" size={18} color={theme.colors.textSecondary} />
        </Pressable>
      </CoreAnimated.View>
    </Animated.View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { minHeight: 54, paddingBottom: 14 },
    body: {
      flexGrow: 1,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      paddingTop: theme.space.row,
      paddingBottom: 9,
      // Room for the ⋯ button, which stands over the row's end.
      paddingRight: 30,
    },
    more: {
      position: 'absolute',
      top: 8,
      right: -12,
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bodyStacked: { flexDirection: 'column', gap: 2 },
    lead: {
      flexGrow: 1,
      flexShrink: 1,
      minWidth: 0,
      flexDirection: 'row',
      columnGap: ROW_GAP,
      alignItems: 'center',
    },
    rule: { marginLeft: ROW_TEXT },
    names: { flex: 1, minWidth: 0 },
    title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
    name: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    parent: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
    caption: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    end: {
      flexShrink: 0,
      maxWidth: '52%',
      textAlign: 'right',
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 20,
      color: theme.colors.textSecondary,
    },
    endStacked: { maxWidth: '100%', textAlign: 'left', paddingLeft: ROW_TEXT },
    amount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    bad: { color: theme.colors.expenseText },
    ahead: { color: theme.colors.warnInk },
  })
);
