import { memo, ReactNode, useEffect, useMemo, useState } from 'react';
import { View, Pressable, Animated } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { withPressedTint } from '@/lib/pressed';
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
import { styles } from './categories.styles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function CategoryTile({
  category,
  context,
  count,
  uses,
  selected,
  nested,
  onPress,
  onLongPress,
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
  /** Both are handed the category, so one function can serve every tile and a tile is drawn again only for its own changes. */
  onPress: (cat: Category) => void;
  onLongPress: (cat: Category) => void;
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
  const subline = nested
    ? null
    : [context ?? countLabel, context ? null : usage].filter(Boolean).join(' · ') || (context ? null : usage);
  return (
    <View style={[styles.categoryRowShell, selected && styles.selectedRow]}>
      <AnimatedPressable
        style={[styles.tile, nested && styles.tileNested, animatedStyle]}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => onPress(category)}
        onLongPress={() => onLongPress(category)}
        accessibilityRole="button"
        accessibilityLabel={
          count
            ? `${category.name}, ${count} subcategor${count === 1 ? 'y' : 'ies'}`
            : context
              ? `${category.name}, in ${context}`
              : category.name
        }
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

/** A panel has opened or closed by then: Collapsible's wait for its first measure, its glide, and a little over. */
const PANEL_SETTLED = 150 + DURATIONS.standard + 50;

/** A single list keeps an expanded group attached to its own parent. */
export function CategoryRows<T extends { id: string }>({
  items,
  searching = false,
  moving = true,
  renderRow,
  panelAfter,
}: {
  items: T[];
  searching?: boolean;
  /** False while a panel glides: the rows below follow its height, and must not also slide on their own. */
  moving?: boolean;
  renderRow: (item: T) => ReactNode;
  panelAfter?: (item: T) => ReactNode;
}) {
  return (
    <View style={styles.categoryList}>
      {items.map((item, index) => {
        const style = index > 0 ? styles.categoryDivider : undefined;
        const content = (
          <>
            {renderRow(item)}
            {panelAfter?.(item)}
          </>
        );
        return searching ? (
          <View key={item.id} style={style}>
            {content}
          </View>
        ) : (
          <MovingRow key={item.id} moving={moving} style={style}>
            {content}
          </MovingRow>
        );
      })}
    </View>
  );
}

/**
 * Parent rows open their subcategories directly beneath them. A childless row opens its editor.
 */
export function CategorySection({
  cats,
  useCounts,
  onAddSub,
  onEdit,
  onManage,
}: {
  cats: Category[];
  /** Entries per category id; left out, the rows say nothing about use. */
  useCounts?: ReadonlyMap<string, number>;
  /** Adds a subcategory under a parent: a row at the end of its open panel. */
  onAddSub?: (parent: Category) => void;
  onEdit: (cat: Category) => void;
  onManage: (cat: Category) => void;
}) {
  const topLevel = topLevelOnly(cats);
  const groups = useMemo(() => groupChildren(cats), [cats]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [gliding, setGliding] = useState(false);
  useEffect(() => {
    if (!gliding) return;
    const timer = setTimeout(() => setGliding(false), PANEL_SETTLED);
    return () => clearTimeout(timer);
  }, [gliding, openId]);
  // One function for every tile (it always acts on the categories as they are now): a parent opens or closes its panel, a
  // childless one is edited.
  const onTile = useStableCallback((cat: Category) => {
    if (groups.has(cat.id)) {
      setGliding(true);
      setOpenId((id) => (id === cat.id ? null : cat.id));
    } else onEdit(cat);
  });

  return (
    <CategoryRows
      items={topLevel}
      moving={!gliding}
      renderRow={(cat) => {
        const kids = groups.get(cat.id) ?? [];
        return (
          <MemoCategoryTile
            category={cat}
            count={kids.length || undefined}
            uses={useCounts && usesOf(useCounts, cat, kids)}
            selected={openId === cat.id}
            onPress={onTile}
            onLongPress={onManage}
          />
        );
      }}
      panelAfter={(parent) => {
        const kids = groups.get(parent.id);
        if (!kids) return null;
        return (
          <Collapsible open={parent.id === openId}>
            {() => (
              <View style={styles.panelWrap}>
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
      }}
    />
  );
}

/** Entries under a parent and all its subcategories. */
function usesOf(counts: ReadonlyMap<string, number>, parent: Category, kids: Category[]): number {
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
