import { memo, ReactNode, useEffect, useMemo, useState } from 'react';
import { View, Pressable, Animated } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { Collapsible } from '@/components/Collapsible';
import { DURATIONS } from '@/lib/motionTimings';
import { MovingRow } from '@/components/MovingRow';
import { Text } from '@/components/Text';
import { Category } from '@/types';
import { topLevelOnly, groupChildren } from '@/lib/categoryTree';
import { CategoryIcon } from '@/components/CategoryIcon';
import { useAccent } from '@/theme/AccentContext';
import { usePressScale } from '@/hooks/usePressScale';
import { useStableCallback } from '@/hooks/useStableCallback';
import { useStacked } from '@/hooks/useStacked';
import { styles } from './categories.styles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function CategoryTile({
  category,
  context,
  count,
  uses,
  selected,
  nested,
  grid,
  onPress,
  onLongPress,
  onWarm,
}: {
  category: Category;
  context?: string;
  /** A parent's subcategory count, shown below its name. */
  count?: number;
  /** Entries filed under it (a parent: with its subcategories). Not given: nothing is said. */
  uses?: number;
  /** The parent whose pills are open below. */
  selected?: boolean;
  /** A subcategory inside its parent's open panel: a smaller icon and a lower row. */
  nested?: boolean;
  /** A card in the two-across grid: the icon above the name, ⋯ in the corner. */
  grid?: boolean;
  /** Both are handed the category, so one function can serve every tile and a tile is drawn again only for its own changes. */
  onPress: (cat: Category) => void;
  onLongPress: (cat: Category) => void;
  /** A finger is down on a grid card. */
  onWarm?: (cat: Category) => void;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  const { accent } = useAccent();
  const usage =
    uses === undefined || category.archived
      ? null
      : uses === 0
        ? 'Unused'
        : `${uses} ${uses === 1 ? 'entry' : 'entries'}`;
  const countLabel = count ? `${count} ${count === 1 ? 'subcategory' : 'subcategories'}` : null;
  const subline = nested ? null : (context ?? [countLabel, usage].filter(Boolean).join(' · '));
  // What the tile writes under its name, spoken with it (the label replaces the text inside).
  const spoken = [category.name, context ? `in ${context}` : countLabel, context ? null : usage]
    .filter(Boolean)
    .join(', ');
  if (grid) {
    const line = usage && count ? `${usage} · ${count} inside` : (usage ?? countLabel);
    return (
      <View style={[styles.gridCard, selected && styles.selectedRow]}>
        <AnimatedPressable
          style={[styles.gridBody, animatedStyle]}
          onPressIn={() => {
            onPressIn();
            onWarm?.(category);
          }}
          onPressOut={onPressOut}
          onPress={() => {
            if (count) haptics.tap();
            onPress(category);
          }}
          onLongPress={() => onLongPress(category)}
          accessibilityRole="button"
          accessibilityLabel={spoken}
          accessibilityState={count ? { expanded: !!selected } : undefined}
          accessibilityHint={
            count ? (selected ? 'Hide subcategories.' : 'Show subcategories.') : 'Edit category.'
          }
        >
          <CategoryIcon name={category.icon} color={category.color} square={36} size={17} />
          <Text style={[styles.tileName, styles.gridName]}>{category.name}</Text>
          <View style={styles.gridLine}>
            {line && <Text style={[styles.tileCount, styles.gridCount]}>{line}</Text>}
            {!!count && (
              <Feather
                name={selected ? 'chevron-up' : 'chevron-down'}
                size={14}
                color={theme.colors.textSecondary}
              />
            )}
          </View>
        </AnimatedPressable>
        <Pressable
          onPress={() => onLongPress(category)}
          accessibilityRole="button"
          accessibilityLabel={`More options for ${category.name}`}
          style={withPressedTint(accent, styles.gridMore)}
        >
          <Feather name="more-horizontal" size={18} color={theme.colors.textSecondary} />
        </Pressable>
      </View>
    );
  }
  return (
    <View style={[styles.categoryRowShell, selected && styles.selectedRow]}>
      <AnimatedPressable
        style={[styles.tile, nested && styles.tileNested, animatedStyle]}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => {
          if (count) haptics.tap();
          onPress(category);
        }}
        onLongPress={() => onLongPress(category)}
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityState={count ? { expanded: !!selected } : undefined}
        accessibilityHint={
          category.archived
            ? 'Manage archived category.'
            : count
              ? selected
                ? 'Hide subcategories.'
                : 'Show subcategories.'
              : 'Edit category.'
        }
      >
        {/* A subcategory has no icon of its own to show here: it would only repeat its parent’s. */}
        {!nested && <CategoryIcon name={category.icon} color={category.color} square={40} size={18} />}
        <View style={styles.tileText}>
          <Text style={styles.tileName}>{category.name}</Text>
          {/* One quiet line under the name: what it holds, then how often it is used. */}
          {subline && <Text style={styles.tileCount}>{subline}</Text>}
        </View>
        {nested && usage && <Text style={styles.tileUses}>{usage}</Text>}
        {/* A row that only edits has no icon: the whole row is the button, and ⋯ carries the rest. */}
        {(count || category.archived) && (
          <Feather
            name={count ? (selected ? 'chevron-up' : 'chevron-down') : 'chevron-right'}
            size={16}
            color={theme.colors.textSecondary}
          />
        )}
      </AnimatedPressable>
      {!category.archived && (
        <Pressable
          onPress={() => onLongPress(category)}
          accessibilityRole="button"
          accessibilityLabel={`More options for ${category.name}`}
          style={withPressedTint(accent, styles.categoryMore)}
        >
          <Feather name="more-horizontal" size={18} color={theme.colors.textSecondary} />
        </Pressable>
      )}
    </View>
  );
}

/** The tile that is drawn again only when what it shows changes. */
export const MemoCategoryTile = memo(CategoryTile);

/** About the height of a subcategory's row, and of the actions under them, before they are measured. */
const KID_ESTIMATE = 45;
const ACTIONS_ESTIMATE = 68;

/** A panel has opened or closed by then: Collapsible's wait for its first measure, its glide, and a little over. */
const PANEL_SETTLED = 150 + DURATIONS.standard + 50;

/** One card of rows with a hairline between: what a search found, or the archive. */
export function CategoryRows<T extends { id: string }>({
  items,
  searching = false,
  renderRow,
}: {
  items: T[];
  searching?: boolean;
  renderRow: (item: T) => ReactNode;
}) {
  return (
    <View style={styles.categoryList}>
      {items.map((item, index) => {
        const style = index > 0 ? styles.categoryDivider : undefined;
        const content = renderRow(item);
        return searching ? (
          <View key={item.id} style={style}>
            {content}
          </View>
        ) : (
          <MovingRow key={item.id} style={style}>
            {content}
          </MovingRow>
        );
      })}
    </View>
  );
}

/**
 * The categories as cards, two across (one with large text). With use counts they run most used first, and the ones
 * never used fold into one card below. A parent opens its subcategories in a panel under its row; a childless card
 * opens its editor.
 */
export function CategorySection({
  cats,
  useCounts,
  onAddSub,
  onEdit,
  onManage,
}: {
  cats: Category[];
  /** Entries per category id; left out, the cards say nothing about use and keep the order given. */
  useCounts?: ReadonlyMap<string, number>;
  /** Adds a subcategory under a parent: a row at the end of its open panel. */
  onAddSub?: (parent: Category) => void;
  onEdit: (cat: Category) => void;
  onManage: (cat: Category) => void;
}) {
  const topLevel = topLevelOnly(cats);
  const groups = useMemo(() => groupChildren(cats), [cats]);
  const across = useStacked() ? 1 : 2;
  const [openId, setOpenId] = useState<string | null>(null);
  // The card under the finger: its panel is built before the tap lands, so it glides open with it.
  const [warmId, setWarmId] = useState<string | null>(null);
  const [showUnused, setShowUnused] = useState(false);
  const [warmUnused, setWarmUnused] = useState(false);
  const [gliding, setGliding] = useState(false);
  useEffect(() => {
    if (!gliding) return;
    const timer = setTimeout(() => setGliding(false), PANEL_SETTLED);
    return () => clearTimeout(timer);
  }, [gliding, openId]);
  // One function for every card (it always acts on the categories as they are now): a parent opens or closes its panel,
  // a childless one is edited.
  const onTile = useStableCallback((cat: Category) => {
    if (groups.has(cat.id)) {
      setGliding(true);
      setOpenId((id) => (id === cat.id ? null : cat.id));
    } else onEdit(cat);
  });

  const onTileDown = useStableCallback((cat: Category) => {
    if (groups.has(cat.id)) setWarmId(cat.id);
  });

  const uses = (cat: Category) => (useCounts ? usesOf(useCounts, cat, groups.get(cat.id) ?? []) : undefined);
  const ordered = useCounts ? [...topLevel].sort((a, b) => uses(b)! - uses(a)!) : topLevel;
  const used = useCounts ? ordered.filter((cat) => uses(cat)! > 0) : [];
  // With nothing used yet there is nothing to fold away: every category is shown.
  const unused = used.length ? ordered.filter((cat) => uses(cat) === 0) : [];
  const shown = used.length ? used : ordered;

  const panel = (parent: Category) => {
    const kids = groups.get(parent.id);
    if (!kids) return null;
    return (
      <Collapsible
        key={parent.id}
        open={parent.id === openId}
        warm={parent.id === warmId}
        estimate={kids.length * KID_ESTIMATE + ACTIONS_ESTIMATE}
      >
        {() => (
          <View style={styles.gridPanel}>
            {kids.map((child, index) => (
              <View key={child.id} style={index > 0 ? styles.categoryDivider : undefined}>
                <MemoCategoryTile
                  nested
                  category={child}
                  uses={useCounts?.get(child.id) ?? (useCounts ? 0 : undefined)}
                  onPress={onEdit}
                  onLongPress={onManage}
                />
              </View>
            ))}
            <View style={styles.panelActions}>
              <PanelAction icon="edit-2" label={`Edit ${parent.name}`} onPress={() => onEdit(parent)} />
              {onAddSub && (
                <PanelAction icon="plus" label="Add subcategory" onPress={() => onAddSub(parent)} />
              )}
            </View>
          </View>
        )}
      </Collapsible>
    );
  };

  const grid = (list: Category[]) => {
    const rows: Category[][] = [];
    for (let i = 0; i < list.length; i += across) rows.push(list.slice(i, i + across));
    return (
      <View style={styles.grid}>
        {rows.map((row) => (
          <MovingRow key={row[0].id} moving={!gliding}>
            <View style={styles.gridRow}>
              {row.map((cat) => (
                <View key={cat.id} style={styles.gridCell}>
                  <MemoCategoryTile
                    grid
                    category={cat}
                    count={groups.get(cat.id)?.length || undefined}
                    uses={uses(cat)}
                    selected={openId === cat.id}
                    onPress={onTile}
                    onWarm={onTileDown}
                    onLongPress={onManage}
                  />
                </View>
              ))}
              {row.length < across && <View style={styles.gridCell} />}
            </View>
            {row.map(panel)}
          </MovingRow>
        ))}
      </View>
    );
  };

  return (
    <>
      {grid(shown)}
      {unused.length > 0 && (
        <>
          <Pressable
            onPressIn={() => setWarmUnused(true)}
            onPress={() => {
              haptics.tap();
              setShowUnused((v) => !v);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: showUnused }}
            style={withPressed(styles.unused)}
          >
            <Text style={styles.unusedText}>Not used yet · {unused.length}</Text>
            <Feather
              name={showUnused ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={theme.colors.textSecondary}
            />
          </Pressable>
          <Collapsible open={showUnused} warm={warmUnused} estimate={Math.ceil(unused.length / across) * 100}>
            {() => grid(unused)}
          </Collapsible>
        </>
      )}
    </>
  );
}

/** Entries under a parent and all its subcategories. */
export function usesOf(counts: ReadonlyMap<string, number>, parent: Category, kids: Category[]): number {
  return kids.reduce((sum, k) => sum + (counts.get(k.id) ?? 0), counts.get(parent.id) ?? 0);
}

/** A quiet link line at the end of a parent's open panel: edit the parent, or add a subcategory. */
function PanelAction({
  icon,
  label,
  onPress,
}: {
  icon: 'edit-2' | 'plus';
  label: string;
  onPress: () => void;
}) {
  const { accent } = useAccent();
  return (
    <Pressable
      onPress={onPress}
      style={withPressedTint(accent, styles.parentEdit)}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Feather name={icon} size={14} color={theme.colors.link} />
      <Text style={styles.parentEditText}>{label}</Text>
    </Pressable>
  );
}
