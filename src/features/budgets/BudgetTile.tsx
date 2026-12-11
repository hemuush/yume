import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CategoryIcon } from '@/components/CategoryIcon';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { withPressedSurface } from '@/lib/pressed';
import { budgetPace, BUDGET_PACE_LABEL } from '@/lib/pace';
import { categorySentence } from '@/lib/categoryLabel';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/features/home/homeInk';
import { useToday } from './useToday';
import type { BudgetProgress } from '@/db/budgets';

/**
 * One budget as a tile: its icon and name on top, what is left in bold, then a slim bar that fills as the limit is
 * used with a tick where an even spend would be today, and a short line under it. Over is a pale red tile.
 */
export const BudgetTile = memo(function BudgetTile({
  progress,
  width,
  showParent,
  onOpen,
  onMore,
}: {
  progress: BudgetProgress;
  width: number | string;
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
  const fraction = Math.min(1, Math.max(0, progress.percentUsed / 100));
  const left = formatMoney(Math.abs(progress.remainingMinor));
  const caption = ahead
    ? BUDGET_PACE_LABEL.ahead
    : `${formatMoney(progress.spentMinor)} of ${formatMoney(progress.effectiveLimitMinor)}`;
  const label = [
    categorySentence(progress.categoryName, progress.parentName),
    `${formatMoney(progress.spentMinor)} of ${formatMoney(progress.effectiveLimitMinor)}`,
    over ? `${left} over budget` : `${left} left`,
  ].join(', ');
  return (
    <Pressable
      onPress={() => onOpen(progress.budget.id)}
      onLongPress={() => onMore(progress)}
      style={withPressedSurface(accent, theme.colors.home.surface, [
        styles.tile,
        { width: width as number },
        over && styles.tileOver,
      ])}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Press and hold for more options"
    >
      <View style={styles.top}>
        <CategoryIcon name={progress.categoryIcon} color={progress.categoryColor} square={30} size={16} />
        <View style={styles.title}>
          <Text style={styles.name} numberOfLines={1}>
            {progress.categoryName}
          </Text>
          {showParent && progress.parentName && <Text style={styles.parent}>{progress.parentName}</Text>}
        </View>
      </View>
      <View>
        <Text style={[styles.left, over && styles.bad]} numberOfLines={1} adjustsFontSizeToFit>
          {`${left} ${over ? 'over' : 'left'}`}
        </Text>
        <View style={[styles.track, over && styles.trackOver]}>
          <View style={[styles.fill, { width: `${fraction * 100}%`, backgroundColor: bar }]} />
          {pace && <View style={[styles.tick, { left: `${pace.expectedFraction * 100}%` }]} />}
        </View>
        <Text
          style={[styles.caption, ahead && styles.ahead, over && styles.bad]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {caption}
        </Text>
      </View>
    </Pressable>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    tile: {
      minHeight: 116,
      padding: 12,
      borderRadius: 22,
      justifyContent: 'space-between',
      backgroundColor: theme.colors.home.surface,
      ...theme.shadow.card,
    },
    tileOver: { backgroundColor: theme.colors.expenseTint },
    top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { flex: 1, minWidth: 0 },
    name: { fontFamily: theme.font.bodyMedium, fontSize: 13.5, color: homeInk.text },
    parent: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    left: {
      fontFamily: theme.font.bodyBold,
      fontSize: 19,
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
    ahead: { color: theme.colors.warnInk },
    bad: { color: theme.colors.expenseText },
  })
);
