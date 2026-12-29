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
import { Text, MAX_FONT_SCALE } from '@/components/Text';
import { SearchBox } from '@/components/SearchBox';
import { Category } from '@/types';
import { theme } from '@/constants/theme';
import { CategoryIcon } from './CategoryIcon';
import { CategoryGlyph } from './CategoryGlyph';
import { categoryTone } from '@/lib/categoryTone';
import Reanimated from 'react-native-reanimated';
import { CONTENT_ENTER } from '@/lib/animation';
import { Chip } from './Chip';
import { ModalSheet } from './ModalSheet';
import { topLevelOnly, childrenOf, searchCategories } from '@/lib/categoryTree';
import { usePressScale } from '@/hooks/usePressScale';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
/**
 * The narrowest a column gets: room for the longest everyday name ("Miscellaneous", "Entertainment") on one line.
 * Narrower and those split mid-word.
 */
const COLUMN_MIN_WIDTH = 80;

interface Props {
  /** Already filtered to the relevant kind (income/expense) — this component doesn't filter by kind itself. */
  categories: Category[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Adds "Find a category" above the grid. */
  searchable?: boolean;
  /** Tells the host when the search field has the keyboard (Add hides its number pad). */
  onSearchFocusChange?: (focused: boolean) => void;
  /** Shown faded: already used elsewhere (a split's other parts). Still tappable, so the host can say why. */
  dimmedIds?: string[];
  /**
   * Add's calm layout: one row of the first few categories and an "All" tile that opens the whole picker (search, subcategories,
   * New) in a sheet. The picked category shows in the row even when it is not one of the first.
   */
  quick?: boolean;
  /** The quick row's heading. */
  quickTitle?: string;
  /** Adds a "New" tile at the end of the grid (and under an empty search) that opens the host's add-category form. */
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
  searchable,
  onSearchFocusChange,
  dimmedIds,
  quick = false,
  quickTitle = 'What was it for?',
  onAddCategory,
}: Props) {
  const topLevel = topLevelOnly(categories);
  // The grid fills its width evenly: up to four columns, as many as fit, each an equal share,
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
          4,
          Math.max(reflow ? 2 : 3, Math.floor(gridWidth / (COLUMN_MIN_WIDTH * (reflow ? textScale : 1))))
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

  const subcategories = expandedChildren.length > 0 && (
    <Reanimated.View entering={CONTENT_ENTER} style={styles.subGroup}>
      <Text style={styles.subGroupLabel}>{expandedParent?.name}</Text>
      <View style={styles.subChips}>
        {expandedChildren.map((cat) => (
          <View key={cat.id} style={dimmed(cat.id) && styles.dimmed}>
            <Chip
              ledgerStyle
              label={cat.name}
              active={selectedId === cat.id}
              onPress={() => select(cat.id)}
            />
          </View>
        ))}
      </View>
    </Reanimated.View>
  );

  if (quick) {
    // With large text there is room for one tile fewer.
    const QUICK_COUNT = reflow ? 3 : 4;
    const owner = (id: string | null) => {
      const c = categories.find((x) => x.id === id);
      return c ? (c.parentId ?? c.id) : null;
    };
    const pickedTop = topLevel.find((c) => c.id === owner(selectedId));
    let row = topLevel.slice(0, QUICK_COUNT);
    if (pickedTop && !row.some((c) => c.id === pickedTop.id))
      row = [...row.slice(0, QUICK_COUNT - 1), pickedTop];
    const share = gridWidth > 0 ? Math.floor(gridWidth / (QUICK_COUNT + 1)) : undefined;
    const pickInSheet = (id: string) => {
      select(id);
      if (!childrenOf(categories, id).length) setAllOpen(false);
    };
    return (
      <View>
        <Text style={styles.quickLabel}>{quickTitle}</Text>
        <View style={styles.quickRow} onLayout={onGridLayout}>
          {row.map((cat) => (
            <CategoryTile
              key={cat.id}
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
          <CategoryTile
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
        {subcategories}
        <ModalSheet visible={allOpen} onClose={() => setAllOpen(false)} title="All categories">
          <CategoryPicker
            categories={categories}
            selectedId={selectedId}
            onSelect={pickInSheet}
            searchable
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

  const search = searchable && (
    <View style={styles.search}>
      <SearchBox
        label="Find a category"
        placeholder="Find a category"
        value={query}
        onChangeText={setQuery}
        onFocusChange={onSearchFocusChange}
      />
    </View>
  );

  if (query.trim() !== '') {
    const matches = searchCategories(categories, query);
    const parentName = (c: Category) =>
      c.parentId ? categories.find((p) => p.id === c.parentId)?.name : undefined;
    return (
      <View>
        {search}
        {matches.length === 0 ? (
          <View>
            <Text style={styles.noMatch}>No category called “{query.trim()}”</Text>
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
          <View style={styles.grid} onLayout={onGridLayout}>
            {matches.map((cat) => (
              <CategoryTile
                key={cat.id}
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
  return (
    <View>
      {search}
      <View style={styles.grid} onLayout={onGridLayout}>
        {topLevel.map((cat, index) => (
          <Fragment key={cat.id}>
            <CategoryTile
              width={tileWidth}
              dimmed={dimmed(cat.id)}
              active={selectedId === cat.id}
              name={cat.name}
              icon={cat.icon}
              color={cat.color}
              onPress={() => onPressTopLevel(cat)}
            />
            {parentIndex >= 0 && index === subcategoryRowEnd && subcategories}
          </Fragment>
        ))}
        {onAddCategory && (
          <CategoryTile
            width={tileWidth}
            active={false}
            name="New"
            hintLabel="New category"
            icon="plus-circle"
            color={theme.colors.textMuted}
            onPress={onAddCategory}
          />
        )}
      </View>
      {parentIndex < 0 && subcategories}
    </View>
  );
}

/** One tile in the grid — its own component (not inlined in the .map() above) so each gets its own `usePressScale` instance. */
function CategoryTile({
  active,
  name,
  icon,
  color,
  onPress,
  hint,
  width,
  dimmed,
  quick,
  hintLabel,
}: {
  active: boolean;
  name: string;
  icon: string;
  color: string;
  onPress: () => void;
  /** A second, quieter line — a search result's parent ("in Travel"). */
  hint?: string;
  /** An equal share of the grid's width; the fixed default until the grid has measured itself. */
  width?: number;
  dimmed?: boolean;
  /** Add's quick row: a larger tile with a one-line name. */
  quick?: boolean;
  /** The spoken name where the visible one is short ("All" → "All categories"). */
  hintLabel?: string;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.92);
  return (
    <AnimatedPressable
      style={[styles.item, width != null && { width }, animatedStyle]}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={hintLabel ?? (hint ? `${name}, ${hint}` : name)}
      accessibilityState={{ selected: active }}
    >
      <View style={[styles.body, active && !quick && styles.bodyActive, dimmed && styles.dimmed]}>
        {quick ? (
          <View style={[styles.quickTile, active && styles.quickTileActive]}>
            <CategoryGlyph
              name={icon}
              size={22}
              color={active ? theme.colors.onFlat : (categoryTone(color)?.glyph ?? theme.colors.ink)}
            />
            {active && <View style={styles.quickDot} />}
          </View>
        ) : (
          <View style={styles.mark}>
            <CategoryIcon name={icon} color={color} size={17} square={34} ledgerStyle />
          </View>
        )}
        <Text
          style={[styles.name, active && styles.nameActive]}
          // A long name shrinks a little first; a single word is then shortened, never broken in the middle.
          numberOfLines={name.includes(' ') ? 2 : 1}
          // The quick row shares one line between four tiles, so its names stop growing before they collide.
          {...(quick ? { maxFontSizeMultiplier: 1.1 } : null)}
          adjustsFontSizeToFit
          // Enough for "Entertainment" in a quarter of a 360 dp phone at 130% text.
          minimumFontScale={quick ? 0.8 : 0.7}
        >
          {name}
        </Text>
        {hint && (
          <Text style={styles.hint} numberOfLines={1}>
            {hint}
          </Text>
        )}
      </View>
    </AnimatedPressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    quickLabel: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
      marginHorizontal: 8,
      marginBottom: 8,
    },
    quickRow: { flexDirection: 'row' },
    // Columns are an equal share of the width (see `cols` above), so only rows need a gap.
    grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
    body: { alignItems: 'center', alignSelf: 'stretch', paddingVertical: 2 },
    // The picked tile: a light tint behind the whole tile.
    bodyActive: { borderRadius: theme.radius.lg, backgroundColor: theme.colors.home.selected },
    dimmed: { opacity: theme.opacity.limit },
    quickTile: {
      width: 52,
      height: 52,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.surface,
      ...theme.shadow.card,
    },
    // The picked one: the logo's sky, with its coral dot.
    quickTileActive: { backgroundColor: theme.colors.primary },
    quickDot: {
      position: 'absolute',
      top: -3,
      right: -3,
      width: 13,
      height: 13,
      borderRadius: 7,
      borderWidth: 2,
      borderColor: theme.colors.home.background,
      backgroundColor: theme.colors.coral,
    },
    item: { width: 64, alignItems: 'center' },
    mark: { padding: 4 },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      lineHeight: 13,
      color: theme.colors.textSecondary,
      marginTop: 5,
      textAlign: 'center',
      paddingHorizontal: 2,
    },
    nameActive: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    hint: {
      fontFamily: theme.font.body,
      fontSize: 11,
      color: theme.colors.textMuted,
      textAlign: 'center',
    },
    search: { marginBottom: 8 },
    noMatch: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted, paddingVertical: 8 },
    noMatchAdd: { minHeight: 44, justifyContent: 'center' },
    noMatchAddText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textSecondary },
    subGroup: {
      width: '100%',
      paddingTop: 8,
      paddingBottom: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.home.edge,
    },
    subGroupLabel: {
      fontSize: 12,
      fontFamily: theme.font.bodyBold,
      color: theme.colors.textMuted,
      marginBottom: 8,
    },
    subChips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 14, paddingBottom: 4 },
  })
);
