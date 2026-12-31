import { ChangedGlow } from '@/components/ChangedGlow';
import Animated from 'react-native-reanimated';
import { ROW_EXIT, ROW_LAYOUT } from '@/lib/animation';
import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { GrowFill } from '@/components/GrowFill';
import { Text } from '@/components/Text';
import { CategoryIcon } from '@/components/CategoryIcon';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { withPressedSurface } from '@/lib/pressed';
import { budgetPace, BUDGET_PACE_LABEL } from '@/lib/pace';
import { categorySentence } from '@/lib/categoryLabel';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/theme/ink';
import { useToday } from '@/hooks/useToday';
import { monthDayInfo } from './budgetsOverview';
import type { BudgetProgress } from '@/db/budgets';

/**
 * One budget as a tile: its icon and name on top, what is left in bold, then a slim bar that fills as the limit is
 * used with a tick where an even spend would be today, what a day allows, and a short line under it. Over is a pale red tile.
 */
export const BudgetTile = memo(function BudgetTile({
  progress,
  width,
  showParent,
  onOpen,
  onMore,
}: {
  progress: BudgetProgress;
  width: number;
  showParent?: boolean;
  onOpen: (id: string) => void;
  onMore: (progress: BudgetProgress) => void;
}) {
  const { accent } = useAccent();
  const today = useToday();
  const over = progress.overBudget;
  const current = progress.budget.periodMonth === today.slice(0, 7);
  const pace = current ? budgetPace(progress.percentUsed / 100, today) : null;
  const ahead = !over && pace?.state === 'ahead';
  const bar = over ? theme.colors.expenseText : ahead ? theme.colors.warnInk : theme.colors.slice.saved;
  const left = formatMoney(Math.abs(progress.remainingMinor));
  const caption = `${formatMoney(progress.spentMinor)} of ${formatMoney(progress.effectiveLimitMinor)}`;
  const daysLeft = monthDayInfo(today).daysLeft;
  const perDay =
    pace && !over && progress.remainingMinor > 0 && daysLeft > 0
      ? `${formatMoney(Math.floor(progress.remainingMinor / daysLeft))} a day`
      : null;
  const label = [
    categorySentence(progress.categoryName, progress.parentName),
    caption,
    ...(ahead ? [BUDGET_PACE_LABEL.ahead] : []),
    over ? `${left} over budget` : `${left} left`,
    ...(perDay ? [perDay] : []),
  ].join(', ');
  return (
    <Animated.View layout={ROW_LAYOUT} exiting={ROW_EXIT} needsOffscreenAlphaCompositing>
      <Pressable
        onPress={() => onOpen(progress.budget.id)}
        onLongPress={() => onMore(progress)}
        style={withPressedSurface(accent, theme.colors.home.surface, [
          styles.tile,
          { width },
          over && styles.tileOver,
        ])}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Press and hold for more options"
      >
        <ChangedGlow
          id={`budget:${progress.budget.id}`}
          signature={`${progress.spentMinor}|${progress.effectiveLimitMinor}`}
          radius={theme.radius.xl}
        />
        <View style={styles.top}>
          <CategoryIcon name={progress.categoryIcon} color={progress.categoryColor} square={30} size={16} />
          <View style={styles.title}>
            <Text style={styles.name}>{progress.categoryName}</Text>
            {showParent && progress.parentName && <Text style={styles.parent}>{progress.parentName}</Text>}
          </View>
        </View>
        <View>
          <Text style={[styles.left, over && styles.bad]} numberOfLines={1} adjustsFontSizeToFit>
            {`${left} ${over ? 'over' : 'left'}`}
          </Text>
          {perDay && <Text style={[styles.caption, ahead && styles.ahead]}>{perDay}</Text>}
          <View style={[styles.track, over && styles.trackOver]}>
            <GrowFill
              animKey={`budget-tile:${progress.budget.id}`}
              pct={progress.percentUsed}
              style={[styles.fill, { backgroundColor: bar }]}
            />
            {pace && <View style={[styles.tick, { left: `${pace.expectedFraction * 100}%` }]} />}
          </View>
          <Text style={styles.caption}>{caption}</Text>
          {ahead && <Text style={[styles.caption, styles.ahead]}>{BUDGET_PACE_LABEL.ahead}</Text>}
        </View>
      </Pressable>
    </Animated.View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    tile: {
      flexGrow: 1,
      minHeight: 116,
      gap: 8,
      padding: 12,
      borderRadius: theme.radius.xl,
      justifyContent: 'space-between',
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
      ...theme.shadow.card,
    },
    tileOver: { backgroundColor: theme.colors.expenseTint },
    top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { flex: 1, minWidth: 0 },
    name: { fontFamily: theme.font.bodyBold, fontSize: 15, color: homeInk.text },
    parent: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    left: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      letterSpacing: -0.4,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    track: {
      height: 6,
      borderRadius: 3,
      marginTop: 7,
      marginBottom: 6,
      backgroundColor: homeInk.rest,
    },
    trackOver: { backgroundColor: theme.colors.expenseTint },
    fill: { height: 6, borderRadius: 3 },
    tick: {
      position: 'absolute',
      top: -2,
      width: 2,
      height: 10,
      borderRadius: 1,
      backgroundColor: homeInk.text,
      opacity: 0.45,
    },
    caption: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    ahead: { marginTop: 2, fontFamily: theme.font.bodyBold, color: theme.colors.warnInk },
    bad: { color: theme.colors.expenseText },
  })
);
