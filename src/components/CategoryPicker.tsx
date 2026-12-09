import { Fragment, useEffect, useEffectEvent, useState } from 'react';
import {
  View,
  Pressable,
  Animated,
  StyleSheet,
  Keyboard,
  LayoutChangeEvent,
  useWindowDimensions,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text, TextInput, MAX_FONT_SCALE } from '@/components/Text';
import { Category } from '@/types';
import { theme } from '@/constants/theme';
import { CategoryIcon } from './CategoryIcon';
import Reanimated from 'react-native-reanimated';
import { CONTENT_ENTER } from '@/lib/animation';
import { Chip } from './Chip';
import { ModalSheet } from './ModalSheet';
import { topLevelOnly, childrenOf, searchCategories } from '@/lib/categoryTree';
import { usePressScale } from '@/hooks/usePressScale';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { softTint } from './softTint';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
/**
 * The narrowest a medal column gets: the 48px tile, its ring, and room for the longest everyday name ("Miscellaneous",
 * "Entertainment") on one line. Narrower and those split mid-word.
 */
const MEDAL_MIN_WIDTH = 80;

interface Props {
  /** Already filtered to the relevant kind (income/expense) — this component doesn't filter by kind itself. */
  categories: Category[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** 'medal' matches the icon-tile picker (New Transaction); 'chip' matches the plain pill picker used elsewhere. */
  variant: 'medal' | 'chip';
  /** Adds "Find a category" above the medal grid. */
  searchable?: boolean;
  /** Tells the host when the search field has the keyboard (Add hides its number pad). */
  onSearchFocusChange?: (focused: boolean) => void;
  /** Shown faded: already used elsewhere (a split's other parts). Still tappable, so the host can say why. */
  dimmedIds?: string[];
  minColumnWidth?: number;
  /** Tighter medal spacing for Add, without changing names or touch targets. */
  compact?: boolean;
  /**
   * Add's calm layout: one row of the first few categories and an "All" tile that opens the whole picker (search, subcategories,
   * New) in a sheet. The picked category shows in the row even when it is not one of the first.
   */
  quick?: boolean;
  /** Adds a "New" tile at the end of the medal grid (and under an empty search) that opens the host's add-category form. */
  onAddCategory?: () => void;
}

/**
 * Shows top-level categories only; selecting one with subcategories reveals them in a smaller row beneath,
 * so subcategories ("Zomato" under "Food & Dining") don't each take a slot in the main grid.
 */
export function CategoryPicker({
  categories,
  selectedId,
  onSelect,
  variant,
  searchable,
  onSearchFocusChange,
  dimmedIds,
  minColumnWidth = MEDAL_MIN_WIDTH,
  compact = false,
  quick = false,
  onAddCategory,
}: Props) {
  const topLevel = topLevelOnly(categories);
  // The medal grid fills its width evenly: as many columns as fit, each an equal share,
  // so a row never ends in a lopsided gap on the right.
  const [gridWidth, setGridWidth] = useState(0);
  // Past the reflow size a tile's name no longer shrinks to fit (Text turns that off), so each column needs the
  // room the longest name takes at that size: fewer, wider columns instead of "Entertainm" over "ent".
  const { fontScale } = useWindowDimensions();
  const textScale = Math.min(MAX_FONT_SCALE, Math.max(1, fontScale));
  const reflow = textScale > theme.accessibility.reflowFontScale;
  const cols =
    gridWidth > 0
      ? Math.min(
          compact ? 4 : Infinity,
          Math.max(reflow ? 2 : 3, Math.floor(gridWidth / (minColumnWidth * (reflow ? textScale : 1))))
        )
      : 0;
  const tileWidth = cols > 0 ? Math.floor(gridWidth / cols) : undefined;
  const onGridLayout = (e: LayoutChangeEvent) => {
    // Rounding up a fractional width can force the last tile in every row to wrap.
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w !== gridWidth) setGridWidth(w);
  };
  const dimmed = (id: string) => !!dimmedIds?.includes(id);
  const [query, setQuery] = useState('');
  const [allOpen, setAllOpen] = useState(false);
  const matches = searchCategories(categories, query);
  const [expandedParentId, setExpandedParentId] = useState<string | null>(() => {
    const selected = categories.find((c) => c.id === selectedId);
    if (!selected) return null;
    return selected.parentId ?? (childrenOf(categories, selected.id).length ? selected.id : null);
  });

  // Keeps the right group expanded when `selectedId` changes from outside (editing a subcategory
  // transaction, or the host form resetting to null), not just on local taps.
  // An Effect Event reads the latest `categories` without re-running the effect: the caller re-creates the
  // list every render, and the open group should follow the selection only.
  const syncExpandedParent = useEffectEvent((id: string | null) => {
    if (!id) {
      setExpandedParentId(null);
      return;
    }
    const selected = categories.find((c) => c.id === id);
    if (!selected) return;
    if (selected.parentId) setExpandedParentId(selected.parentId);
    else setExpandedParentId(childrenOf(categories, selected.id).length ? selected.id : null);
  });
  useEffect(() => {
    syncExpandedParent(selectedId);
  }, [selectedId]);

  // A light tick on every pick, the same one toggles and tabs give.
  const select = (id: string) => {
    haptics.tap();
    onSelect(id);
  };

  const onPressTopLevel = (cat: Category) => {
    select(cat.id);
    const kids = childrenOf(categories, cat.id);
    setExpandedParentId(kids.length ? cat.id : null);
  };

  const expandedChildren = expandedParentId ? childrenOf(categories, expandedParentId) : [];
  const expandedParent = expandedParentId ? categories.find((c) => c.id === expandedParentId) : undefined;

  if (variant === 'chip') {
    return (
      <View>
        <View style={styles.chipRow}>
          {topLevel.map((cat) => (
            <Chip
              key={cat.id}
              label={cat.name}
              active={selectedId === cat.id}
              onPress={() => onPressTopLevel(cat)}
              activeBorderColor={cat.color}
            />
          ))}
        </View>
        {expandedChildren.length > 0 && (
          <View style={styles.subGroup}>
            <Text style={styles.subGroupLabel}>{expandedParent?.name} ›</Text>
            <View style={styles.chipRow}>
              {expandedChildren.map((cat) => (
                <Chip
                  key={cat.id}
                  label={cat.name}
                  active={selectedId === cat.id}
                  onPress={() => select(cat.id)}
                  activeBorderColor={cat.color}
                />
              ))}
            </View>
          </View>
        )}
      </View>
    );
  }

  if (quick && variant === 'medal') {
    const QUICK_COUNT = 4;
    const owner = (id: string | null) => {
      const c = categories.find((x) => x.id === id);
      return c ? (c.parentId ?? c.id) : null;
    };
    const pickedTop = topLevel.find((c) => c.id === owner(selectedId));
    let row = topLevel.slice(0, QUICK_COUNT);
    if (pickedTop && !row.some((c) => c.id === pickedTop.id))
      row = [...row.slice(0, QUICK_COUNT - 1), pickedTop];
    const share = gridWidth > 0 ? Math.floor(gridWidth / (QUICK_COUNT + 1)) : undefined;
    const pickedName = categories.find((c) => c.id === selectedId)?.name;
    const subs = expandedChildren.length > 0 && (
      <Reanimated.View entering={CONTENT_ENTER} style={[styles.subGroup, styles.inlineSubGroup]}>
        <Text style={styles.subGroupLabel}>{expandedParent?.name}</Text>
        <View style={styles.inlineSubChips}>
          {expandedChildren.map((cat) => (
            <Chip
              key={cat.id}
              ledgerStyle
              label={cat.name}
              active={selectedId === cat.id}
              onPress={() => select(cat.id)}
            />
          ))}
        </View>
      </Reanimated.View>
    );
    const pickInSheet = (id: string) => {
      select(id);
      if (!childrenOf(categories, id).length) setAllOpen(false);
    };
    return (
      <View>
        <View style={styles.quickHead}>
          <Text style={styles.quickLabel}>CATEGORY</Text>
          {pickedName ? (
            <Text style={styles.quickPicked} numberOfLines={1}>
              {pickedName}
            </Text>
          ) : null}
        </View>
        <View style={styles.quickRow} onLayout={onGridLayout}>
          {row.map((cat) => (
            <MedalTile
              key={cat.id}
              compact
              quick
              width={share}
              dimmed={dimmed(cat.id)}
              active={owner(selectedId) === cat.id}
              name={cat.name}
              icon={cat.icon}
              color={cat.color}
              onPress={() => onPressTopLevel(cat)}
            />
          ))}
          <MedalTile
            compact
            quick
            width={share}
            active={false}
            name="All"
            hintLabel="All categories"
            icon="view-grid-outline"
            color={theme.colors.textSecondary}
            onPress={() => setAllOpen(true)}
          />
        </View>
        {subs}
        <ModalSheet visible={allOpen} onClose={() => setAllOpen(false)} title="All categories">
          <CategoryPicker
            categories={categories}
            selectedId={selectedId}
            onSelect={pickInSheet}
            variant="medal"
            searchable
            compact
            dimmedIds={dimmedIds}
            onSearchFocusChange={onSearchFocusChange}
            onAddCategory={
              onAddCategory
                ? () => {
                    setAllOpen(false);
                    onAddCategory();
                  }
                : undefined
            }
          />
        </ModalSheet>
      </View>
    );
  }

  // 'medal' — the icon-tile picker.
  const search = searchable && (
    <View style={[styles.search, compact && styles.searchCompact]}>
      <Feather name="search" size={14} color={theme.colors.textMuted} />
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Find a category"
        placeholderTextColor={theme.colors.textMuted}
        style={styles.searchInput}
        // A search box, not a sentence: no capital at the start, no autocorrect.
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        onFocus={() => onSearchFocusChange?.(true)}
        onBlur={() => onSearchFocusChange?.(false)}
        accessibilityLabel="Find a category"
      />
      {query !== '' && (
        <Pressable
          style={withPressed()}
          onPress={() => setQuery('')}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
        >
          <Feather name="x" size={14} color={theme.colors.textMuted} />
        </Pressable>
      )}
    </View>
  );

  if (query.trim() !== '') {
    const parentName = (c: Category) =>
      c.parentId ? categories.find((p) => p.id === c.parentId)?.name : undefined;
    return (
      <View>
        {search}
        {matches.length === 0 ? (
          <View>
            <Text style={styles.noMatch}>No category called "{query.trim()}"</Text>
            {onAddCategory && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  Keyboard.dismiss();
                  onAddCategory();
                }}
                style={withPressed(styles.noMatchAdd)}
              >
                <Text style={styles.noMatchAddText}>Add a new category</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={[styles.medalGrid, compact && styles.medalGridCompact]} onLayout={onGridLayout}>
            {matches.map((cat) => (
              <MedalTile
                key={cat.id}
                compact={compact}
                width={tileWidth}
                dimmed={dimmed(cat.id)}
                active={selectedId === cat.id}
                name={cat.name}
                hint={parentName(cat) ? `in ${parentName(cat)}` : undefined}
                icon={cat.icon}
                color={cat.color}
                onPress={() => {
                  select(cat.id);
                  setQuery('');
                  Keyboard.dismiss();
                }}
              />
            ))}
          </View>
        )}
      </View>
    );
  }

  const parentIndex = topLevel.findIndex((cat) => cat.id === expandedParentId);
  const columns = cols || 3;
  const subcategoryRowEnd = Math.min(
    topLevel.length - 1,
    (Math.floor(parentIndex / columns) + 1) * columns - 1
  );
  const SubcategoryGroup = compact ? Reanimated.View : View;
  const subcategories = expandedChildren.length > 0 && (
    <SubcategoryGroup
      entering={compact ? CONTENT_ENTER : undefined}
      style={[styles.subGroup, compact && styles.inlineSubGroup]}
    >
      <Text style={styles.subGroupLabel}>{expandedParent?.name}</Text>
      <View style={compact ? styles.inlineSubChips : styles.medalGrid}>
        {expandedChildren.map((cat) =>
          compact ? (
            <Chip
              key={cat.id}
              ledgerStyle
              label={cat.name}
              active={selectedId === cat.id}
              onPress={() => select(cat.id)}
            />
          ) : (
            <MedalTile
              key={cat.id}
              compact={compact}
              width={tileWidth}
              dimmed={dimmed(cat.id)}
              active={selectedId === cat.id}
              name={cat.name}
              icon={cat.icon}
              color={cat.color}
              onPress={() => select(cat.id)}
              sub
            />
          )
        )}
      </View>
    </SubcategoryGroup>
  );
  return (
    <View>
      {search}
      <View style={[styles.medalGrid, compact && styles.medalGridCompact]} onLayout={onGridLayout}>
        {topLevel.map((cat, index) => (
          <Fragment key={cat.id}>
            <MedalTile
              compact={compact}
              width={tileWidth}
              dimmed={dimmed(cat.id)}
              active={selectedId === cat.id}
              name={cat.name}
              icon={cat.icon}
              color={cat.color}
              onPress={() => onPressTopLevel(cat)}
            />
            {compact && parentIndex >= 0 && index === subcategoryRowEnd && subcategories}
          </Fragment>
        ))}
        {onAddCategory && (
          <MedalTile
            compact={compact}
            width={tileWidth}
            active={false}
            name="New"
            icon="plus-circle"
            color={theme.colors.textMuted}
            onPress={onAddCategory}
          />
        )}
      </View>
      {(!compact || parentIndex < 0) && subcategories}
    </View>
  );
}

/** One tile in the medal grid — its own component (not inlined in the .map() above) so each gets its own `usePressScale` instance. */
function MedalTile({
  active,
  name,
  icon,
  color,
  onPress,
  sub,
  hint,
  width,
  dimmed,
  compact,
  quick,
  hintLabel,
}: {
  active: boolean;
  name: string;
  icon: string;
  color: string;
  onPress: () => void;
  sub?: boolean;
  /** A second, quieter line — a search result's parent ("in Travel"). */
  hint?: string;
  /** An equal share of the grid's width; the fixed default until the grid has measured itself. */
  width?: number;
  dimmed?: boolean;
  compact?: boolean;
  /** Add's quick row: a larger tile with a one-line name. */
  quick?: boolean;
  /** The spoken name where the visible one is short ("All" → "All categories"). */
  hintLabel?: string;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.92);
  const { accent } = useAccent();
  return (
    <AnimatedPressable
      style={[sub ? styles.medalItemSub : styles.medalItem, width != null && { width }, animatedStyle]}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={hintLabel ?? (hint ? `${name}, ${hint}` : name)}
      accessibilityState={{ selected: active }}
    >
      {/* The fade sits on the contents, not the pressable: the press animation drives the pressable’s own opacity. */}
      <View
        style={[
          styles.medalBody,
          active && [
            styles.medalBodyActive,
            { backgroundColor: compact ? theme.colors.home.selected : softTint(accent, 0.22) },
          ],
          compact && styles.medalBodyCompact,
          dimmed && styles.medalDimmed,
        ]}
      >
        <View
          style={[styles.medalRing, sub && styles.medalRingSub, active && !compact && styles.medalRingActive]}
        >
          <CategoryIcon
            name={icon}
            color={color}
            size={sub ? 15 : quick ? 20 : compact ? 17 : 20}
            square={quick ? 46 : compact ? 34 : sub ? 38 : 48}
            round={!compact}
            ledgerStyle={compact}
          />
        </View>
        {/* A single long word shrinks a little rather than splitting mid-word (larger text sizes, narrow phones). */}
        <Text
          style={[styles.medalName, active && styles.medalNameActive]}
          numberOfLines={quick ? 1 : 2}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
        >
          {name}
        </Text>
        {hint && (
          <Text style={styles.medalHint} numberOfLines={1}>
            {hint}
          </Text>
        )}
      </View>
    </AnimatedPressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    quickHead: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: 8,
      marginHorizontal: 8,
      marginBottom: 4,
    },
    quickLabel: {
      fontFamily: theme.font.bodyBold,
      fontSize: 12,
      letterSpacing: 0.7,
      color: theme.colors.textSecondary,
    },
    quickPicked: { flexShrink: 1, fontFamily: theme.font.bodyBold, fontSize: 12.5, color: theme.colors.link },
    quickRow: { flexDirection: 'row' },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    // Columns are an equal share of the width (see `cols` above), so only rows need a gap.
    medalGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
    medalGridCompact: { rowGap: 8 },
    medalBody: { alignItems: 'center', alignSelf: 'stretch' },
    // Selection changes the ring and tint while vertical padding stays fixed.
    medalBodyCompact: { paddingVertical: 2 },
    medalDimmed: { opacity: 0.35 },
    // The picked tile: a light theme tint behind the whole tile, not only a ring.
    medalBodyActive: { borderRadius: 16, paddingVertical: 4 },
    medalItem: { width: 64, alignItems: 'center' },
    medalItemSub: { width: 56, alignItems: 'center' },
    medalRing: { borderRadius: 30, borderWidth: 2, borderColor: 'transparent', padding: 2 },
    // One consistent "selected" ring across the picker (ink), instead of each
    // tile lighting up in its own category colour.
    medalRingActive: { borderColor: theme.colors.textSecondary },
    medalRingSub: { opacity: 0.88 },
    medalName: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      lineHeight: 13,
      color: theme.colors.textSecondary,
      marginTop: 5,
      textAlign: 'center',
      paddingHorizontal: 2,
    },
    medalNameActive: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    medalHint: {
      fontFamily: theme.font.body,
      fontSize: 11,
      color: theme.colors.textMuted,
      textAlign: 'center',
    },
    search: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 12,
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.inkWash,
    },
    searchInput: {
      flex: 1,
      paddingVertical: 9,
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    searchCompact: {
      marginBottom: 8,
      minHeight: 44,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
    },
    noMatch: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted, paddingVertical: 8 },
    noMatchAdd: { minHeight: 44, justifyContent: 'center' },
    noMatchAddText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textSecondary },
    subGroup: {
      marginTop: 8,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
    },
    subGroupLabel: {
      fontSize: 12,
      fontFamily: theme.font.bodyBold,
      color: theme.colors.textMuted,
      marginBottom: 8,
    },
    inlineSubGroup: {
      width: '100%',
      marginTop: 0,
      paddingTop: 8,
      paddingBottom: 6,
      borderTopColor: theme.colors.home.edge,
    },
    inlineSubChips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 14, paddingBottom: 4 },
  })
);
