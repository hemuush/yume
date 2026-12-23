import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { ScaleButton } from '@/components/ScaleButton';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { blockFill, categoryTone } from '@/lib/categoryTone';
import { hexToRgba } from '@/lib/color';
import { compactMoney } from '@/lib/compactMoney';
import { usePrivacy } from '@/theme/PrivacyContext';
import { reportMoney as money, tileAmount } from './reportMoney';
import type { Rect, SpendBlockTile } from './spendBlocks';

/** Half the gap between two tiles: each keeps it on every side. */
export const TILE_GAP = 1.5;
/** A tile's side padding, and a strip's. */
const PAD = 10;
const STRIP_PAD = 12;
/** From this height a tile has room for its icon above the name and the figure, with air between them. */
const ICON_ABOVE = 78;

/** How far a value has moved from `a` to `b`, eased at both ends. */
export function ramp(a: number, b: number, t: number) {
  'worklet';
  const v = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return v * v * (3 - 2 * v);
}

/**
 * Where a tile is while the picked one grows to fill `to`: the others move out with it, so it reads as moving closer.
 */
export function zoomed(tile: Rect, picked: Rect | null, to: Rect, k: number): Rect {
  'worklet';
  if (!picked || k <= 0) return { x: tile.x, y: tile.y, w: tile.w, h: tile.h };
  const x = picked.x + (to.x - picked.x) * k;
  const y = picked.y + (to.y - picked.y) * k;
  const sx = 1 + (to.w / picked.w - 1) * k;
  const sy = 1 + (to.h / picked.h - 1) * k;
  return {
    x: x + (tile.x - picked.x) * sx,
    y: y + (tile.y - picked.y) * sy,
    w: tile.w * sx,
    h: tile.h * sy,
  };
}

/** The period as one block, cut into where the money went. A category's tile grows into its page. */
export const SpendBlock = memo(function SpendBlock({
  tiles,
  height,
  scale,
  leftName,
  leftNote,
  iconOf,
  picked,
  to,
  zoom,
  onOpen,
  onRest,
}: {
  tiles: SpendBlockTile[];
  height: number;
  /** The phone's text size, which a tile needs more room for. */
  scale: number;
  leftName: string;
  leftNote: string | null;
  iconOf: (id: string) => string | undefined;
  picked: string | null;
  /** The space the picked tile grows into. */
  to: Rect;
  zoom: SharedValue<number>;
  onOpen: (id: string) => void;
  onRest: () => void;
}) {
  const from = tiles.find((t) => t.key === picked) ?? null;
  // The picked tile is drawn last, over the ones it pushes out.
  const order = from ? [...tiles.filter((t) => t !== from), from] : tiles;
  return (
    // The block's own edges line up with the page's cards: the half gap outside its end tiles hangs over the gutter.
    <View style={{ height, marginHorizontal: -TILE_GAP }}>
      {order.map((tile) => (
        <Tile
          key={tile.key}
          tile={tile}
          scale={scale}
          name={tile.kind === 'left' ? leftName : tile.name}
          note={tile.kind === 'left' ? leftNote : null}
          icon={tile.category ? (iconOf(tile.category.categoryId) ?? 'tag') : undefined}
          from={from}
          to={to}
          zoom={zoom}
          onPress={
            tile.kind === 'category' ? () => onOpen(tile.key) : tile.kind === 'rest' ? onRest : undefined
          }
        />
      ))}
    </View>
  );
});

function Tile({
  tile,
  scale,
  name,
  note,
  icon,
  from,
  to,
  zoom,
  onPress,
}: {
  tile: SpendBlockTile;
  scale: number;
  name: string;
  note: string | null;
  icon: string | undefined;
  from: SpendBlockTile | null;
  to: Rect;
  zoom: SharedValue<number>;
  onPress?: () => void;
}) {
  const isPicked = from?.key === tile.key;
  const { x, y, w, h } = tile;
  const start = from ? { x: from.x, y: from.y, w: from.w, h: from.h } : null;
  const frame = useAnimatedStyle(() => {
    const r = zoomed({ x, y, w, h }, start, to, zoom.value);
    return {
      left: r.x + TILE_GAP,
      top: r.y + TILE_GAP,
      width: Math.max(0, r.w - 2 * TILE_GAP),
      height: Math.max(0, r.h - 2 * TILE_GAP),
      // The page behind takes over from the grown tile; the others are gone by then.
      opacity: 1 - (isPicked ? ramp(0.55, 1, zoom.value) : ramp(0.45, 0.95, zoom.value)),
    };
  });
  const face = useAnimatedStyle(() => ({ opacity: 1 - ramp(0, 0.35, zoom.value) }));

  const category = tile.category;
  const { hideAmounts } = usePrivacy();
  const masked = hideAmounts && !!category?.isSensitive;
  const tone = categoryTone(category?.color);
  const fill = category
    ? (blockFill(category.color) ?? theme.colors.home.control)
    : tile.kind === 'left'
      ? hexToRgba(theme.colors.slice.saved, 0.16)
      : tile.kind === 'due'
        ? hexToRgba(theme.colors.idGoldDeep, 0.24)
        : theme.colors.home.control;
  const strip = tile.kind === 'left' || tile.kind === 'due';
  const width = w - 2 * TILE_GAP;
  const tall = h - 2 * TILE_GAP;
  // The last resort for a figure whose short form is still too wide (very large text): it shrinks, never clips.
  const amount = (style: object, fontSize: number, padding = PAD) =>
    masked ? (
      <Amount minor={tile.amountMinor} sensitive style={style} />
    ) : (
      <Text style={style} numberOfLines={1} adjustsFontSizeToFit>
        {tileAmount(tile.amountMinor, width - 2 * padding, fontSize * scale)}
      </Text>
    );
  const glyph = (size: number) =>
    icon ? (
      <CategoryGlyph name={icon} size={size} color={tone ? tone.glyph : theme.colors.ink} />
    ) : (
      <Feather name="more-horizontal" size={size} color={theme.colors.ink} />
    );

  let content;
  if (strip) {
    const narrow = width < 128 * scale;
    content = (
      <View style={s.strip}>
        <Text style={s.name} numberOfLines={1}>
          {tile.kind === 'due' && narrow ? 'Due' : name}
        </Text>
        {narrow ? amount(s.amount, 15, STRIP_PAD) : amount(s.large, 22, STRIP_PAD)}
        {note && tall >= 74 * scale && (
          <Text style={s.note} numberOfLines={2}>
            {note}
          </Text>
        )}
      </View>
    );
  } else if (width >= 78 * scale && tall >= 58 * scale) {
    content = (
      <View style={s.full}>
        {tall >= ICON_ABOVE * scale ? glyph(18) : null}
        <View style={s.words}>
          <Text style={s.name} numberOfLines={1}>
            {name}
          </Text>
          {amount(s.amount, 15)}
        </View>
      </View>
    );
  } else {
    content = (
      <View style={s.small}>
        {glyph(16)}
        {width >= 50 * scale && tall >= 46 * scale && (
          <Text style={s.compact} numberOfLines={1}>
            {masked ? <Amount minor={tile.amountMinor} sensitive /> : compactMoney(tile.amountMinor)}
          </Text>
        )}
      </View>
    );
  }

  const label = `${name}, ${masked ? 'amount hidden' : money(tile.amountMinor)}`;
  return (
    <Animated.View style={[s.tile, { backgroundColor: fill }, frame]}>
      {onPress ? (
        <ScaleButton
          onPress={onPress}
          style={s.press}
          accessibilityRole="button"
          accessibilityLabel={category ? `${label}. Open category` : `${label}. Open breakdown`}
        >
          <Animated.View style={[s.press, face]}>{content}</Animated.View>
        </ScaleButton>
      ) : (
        <Animated.View style={[s.press, face]} accessible accessibilityLabel={label}>
          {content}
        </Animated.View>
      )}
    </Animated.View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    tile: { position: 'absolute', overflow: 'hidden', borderRadius: 14 },
    press: { flex: 1, alignSelf: 'stretch' },
    full: { flex: 1, justifyContent: 'space-between', padding: PAD },
    words: { flex: 1, justifyContent: 'flex-end' },
    small: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
    strip: { flex: 1, paddingHorizontal: STRIP_PAD, paddingVertical: 8, gap: 1 },
    name: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    compact: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
    large: {
      fontFamily: theme.font.bodyBold,
      fontSize: 22,
      letterSpacing: -0.4,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    note: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
  })
);
