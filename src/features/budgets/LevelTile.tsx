import { View, StyleSheet, type AccessibilityRole, type AccessibilityState } from 'react-native';
import { Text } from '@/components/Text';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { ScaleButton } from '@/components/ScaleButton';
import { theme } from '@/constants/theme';
import { blockFill, categoryTone } from '@/lib/categoryTone';
import { hexToHsl, shade } from '@/lib/color';
import { getScheme } from '@/theme/scheme';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/features/home/homeInk';
import { LevelFill } from './LevelFill';

/** The empty part of a tile: its category's hue, just off the page, so the block reads like the one on Reports. */
export function emptyFill(color: string): string {
  if (!categoryTone(color)) return theme.colors.home.surface;
  return getScheme() === 'dark'
    ? shade(color, 87, -Math.min(60, hexToHsl(color)[1] * 0.6))
    : shade(color, 94);
}

/**
 * A tile as Reports' block draws one, holding a level: the category's icon and the limit on top, its name and what is
 * left at the bottom, and its colour filling the tile as far as there is money left. `big` is the size of one that needs a look.
 */
export function LevelTile({
  id,
  name,
  parent,
  icon,
  color,
  level,
  amount,
  unit,
  note,
  tone = 'ok',
  big = false,
  reserve = 0,
  onPress,
  onLongPress,
  label,
  role = 'button',
  state,
}: {
  /** Names the level for its glide from one value to the next. */
  id: string;
  name: string;
  parent?: string | null;
  icon: string;
  color: string;
  level: number;
  amount: string;
  /** The small word after the amount: "left", "over". */
  unit?: string;
  /** The line in the top corner: the limit, or when it runs out. */
  note: string;
  tone?: 'ok' | 'low' | 'over';
  big?: boolean;
  /** Room kept clear at the bottom right, for a button laid over the tile. */
  reserve?: number;
  onPress?: () => void;
  onLongPress?: () => void;
  label: string;
  role?: AccessibilityRole;
  state?: AccessibilityState;
}) {
  const over = tone === 'over';
  const glyph = categoryTone(color)?.glyph ?? theme.colors.ink;
  const body = (
    <>
      {level > 0 && (
        <LevelFill
          animKey={`budget-level:${id}`}
          level={level}
          color={blockFill(color) ?? theme.colors.home.control}
        />
      )}
      <View style={styles.head}>
        <CategoryGlyph name={icon} size={18} color={glyph} />
        <Text style={[styles.note, tone === 'low' && styles.low]} numberOfLines={1} adjustsFontSizeToFit>
          {note}
        </Text>
      </View>
      <View style={reserve > 0 && { paddingRight: reserve }}>
        <Text style={styles.name} numberOfLines={big ? 1 : 2}>
          {name}
        </Text>
        {!!parent && (
          <Text style={styles.note} numberOfLines={1}>
            {parent}
          </Text>
        )}
        <Text
          style={[styles.amount, big && styles.amountBig, over && styles.bad]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {amount}
          {!!unit && <Text style={[styles.unit, over && styles.bad]}> {unit}</Text>}
        </Text>
      </View>
    </>
  );
  const style = [styles.tile, { backgroundColor: over ? theme.colors.expenseTint : emptyFill(color) }];
  if (!onPress)
    return (
      <View style={style} accessible accessibilityLabel={label}>
        {body}
      </View>
    );
  return (
    <ScaleButton
      onPress={onPress}
      onLongPress={onLongPress}
      style={style}
      accessibilityRole={role}
      accessibilityState={state}
      accessibilityLabel={label}
      accessibilityHint={onLongPress ? 'Press and hold for more options' : undefined}
    >
      {body}
    </ScaleButton>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    tile: {
      flex: 1,
      minWidth: 0,
      minHeight: 88,
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 9,
      borderRadius: 14,
      overflow: 'hidden',
      justifyContent: 'space-between',
    },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
    name: { fontFamily: theme.font.bodyMedium, fontSize: 12, lineHeight: 15, color: homeInk.text },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      lineHeight: 18,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    amountBig: { fontFamily: theme.font.bodyBold, fontSize: 17, lineHeight: 20, letterSpacing: -0.3 },
    unit: { fontFamily: theme.font.body, fontSize: 12, letterSpacing: 0, color: homeInk.text },
    note: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, lineHeight: 15, color: homeInk.text },
    low: { fontFamily: theme.font.bodyBold, color: theme.colors.warnInk },
    bad: { color: theme.colors.expenseText },
  })
);
