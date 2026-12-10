import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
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

const RING = 52;
const STROKE = 6;
const R = (RING - STROKE) / 2;

/**
 * One budget as a tile: its category icon inside a ring that fills as the limit is used, with a tick on the ring
 * where an even spend would be today, what is left in bold, and a short line under it. Over is a pale red tile.
 */
export const BudgetTile = memo(function BudgetTile({
  progress,
  width,
  onOpen,
  onMore,
}: {
  progress: BudgetProgress;
  width: number | string;
  onOpen: (id: string) => void;
  onMore: (progress: BudgetProgress) => void;
}) {
  const { accent } = useAccent();
  const today = useToday();
  const over = progress.overBudget;
  const current = progress.budget.periodMonth === today.slice(0, 7);
  const pace = current ? budgetPace(progress.percentUsed / 100, today) : null;
  const ahead = !over && pace?.state === 'ahead';
  const ring = over ? theme.colors.expenseText : ahead ? theme.colors.warnInk : theme.colors.slice.saved;
  const fraction = Math.min(1, Math.max(0, progress.percentUsed / 100));
  const circ = 2 * Math.PI * R;
  const c = RING / 2;
  const tickAngle = pace ? (-90 + pace.expectedFraction * 360) * (Math.PI / 180) : null;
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
        <View style={styles.ring}>
          <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
            <Circle cx={c} cy={c} r={R} stroke={homeInk.rest} strokeWidth={STROKE} fill="none" />
            {fraction > 0 && (
              <Circle
                cx={c}
                cy={c}
                r={R}
                stroke={ring}
                strokeWidth={STROKE}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${fraction * circ} ${circ}`}
                rotation={-90}
                origin={`${c}, ${c}`}
              />
            )}
            {tickAngle != null && (
              <Line
                x1={c + (R - 5) * Math.cos(tickAngle)}
                y1={c + (R - 5) * Math.sin(tickAngle)}
                x2={c + (R + 5) * Math.cos(tickAngle)}
                y2={c + (R + 5) * Math.sin(tickAngle)}
                stroke={homeInk.text}
                strokeOpacity={0.55}
                strokeWidth={2}
              />
            )}
          </Svg>
          <CategoryIcon
            name={progress.categoryIcon}
            color={progress.categoryColor}
            square={30}
            size={15}
            round
          />
        </View>
        <Text style={styles.name} numberOfLines={2}>
          {progress.categoryName}
        </Text>
      </View>
      <View>
        <Text style={[styles.left, over && styles.bad]} numberOfLines={1} adjustsFontSizeToFit>
          {`${left} ${over ? 'over' : 'left'}`}
        </Text>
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
      minHeight: 112,
      padding: 12,
      borderRadius: 22,
      justifyContent: 'space-between',
      backgroundColor: theme.colors.home.surface,
      ...theme.shadow.card,
    },
    tileOver: { backgroundColor: theme.colors.expenseTint },
    top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
    name: { flex: 1, minWidth: 0, fontFamily: theme.font.bodyMedium, fontSize: 13.5, color: homeInk.text },
    left: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    caption: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    ahead: { color: theme.colors.warnInk },
    bad: { color: theme.colors.expenseText },
  })
);
