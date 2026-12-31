import { Fragment, useEffect, useEffectEvent, useState } from 'react';
import { View, Pressable, StyleSheet, Keyboard, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Reanimated from 'react-native-reanimated';
import { Text, MAX_FONT_SCALE } from '@/components/Text';
import { SearchBox } from '@/components/SearchBox';
import { Category } from '@/types';
import { theme } from '@/constants/theme';
import { SECTION_TITLE } from '@/constants/textStyles';
import { CategoryIcon } from './CategoryIcon';
import { Chip } from './Chip';
import { ModalSheet } from './ModalSheet';
import { CONTENT_ENTER } from '@/lib/animation';
import { topLevelOnly, childrenOf, searchCategories } from '@/lib/categoryTree';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';

/** A row's icon slot and the gap after it: names start 36 in, as in every list of the app. */
const ROW_ICON = 20;
const ROW_GAP = 16;

interface Props {
  /** Already filtered to the relevant kind (income/expense) — this component doesn't filter by kind itself. */
  categories: Category[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** "Find a category" over the whole list as ruled rows. Without it the categories are chips. */
  searchable?: boolean;
  /** Tells the host when the search field has the keyboard (Add hides its number pad). */
  onSearchFocusChange?: (focused: boolean) => void;
  /** Shown faded: already used elsewhere (a split's other parts). Still tappable, so the host can say why. */
  dimmedIds?: string[];
  /**
   * Add's calm layout: the first few categories as chips and an "All" chip that opens the whole picker (search,
   * subcategories, New) in a sheet. The picked category shows among the chips even when it is not one of the first.
   */
  quick?: boolean;
  /** The quick chips' heading. */
  quickTitle?: string;
  /** Adds a "New category" action at the end (and under an empty search) that opens the host's add-category form. */
  onAddCategory?: () => void;
}

/**
 * Shows top-level categories only; selecting one with subcategories reveals them as chips beneath it,
 * so subcategories ("Zomato" under "Food & Dining") don't each take a row of their own.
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
  // With large text there is room for one quick chip fewer.
  const { fontScale } = useWindowDimensions();
  const reflow = Math.min(MAX_FONT_SCALE, fontScale) > theme.accessibility.reflowFontScale;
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
    <Reanimated.View
      entering={CONTENT_ENTER}
      style={[styles.subGroup, searchable && !quick && styles.subInRows]}
    >
      <Text style={styles.subGroupLabel}>{expandedParent?.name}</Text>
      <View style={styles.chips}>
        {expandedChildren.map((cat) => (
          <View key={cat.id} style={dimmed(cat.id) && styles.dimmed}>
            <Chip label={cat.name} active={selectedId === cat.id} onPress={() => select(cat.id)} />
          </View>
        ))}
      </View>
    </Reanimated.View>
  );
  /** One top-level category as a chip with its icon. */
  const chip = (cat: Category, active: boolean) => (
    <View key={cat.id} style={[styles.chipSlot, dimmed(cat.id) && styles.dimmed]}>
      <Chip
        label={cat.name}
        icon={cat.icon}
        activeBorderColor={cat.color}
        active={active}
        onPress={() => onPressTopLevel(cat)}
      />
    </View>
  );

  if (quick) {
    const QUICK_COUNT = reflow ? 3 : 4;
    const owner = (id: string | null) => {
      const c = categories.find((x) => x.id === id);
      return c ? (c.parentId ?? c.id) : null;
    };
    const pickedTop = topLevel.find((c) => c.id === owner(selectedId));
    let row = topLevel.slice(0, QUICK_COUNT);
    if (pickedTop && !row.some((c) => c.id === pickedTop.id))
      row = [...row.slice(0, QUICK_COUNT - 1), pickedTop];
    const pickInSheet = (id: string) => {
      select(id);
      if (!childrenOf(categories, id).length) setAllOpen(false);
    };
    return (
      <View>
        <Text style={styles.quickLabel}>{quickTitle}</Text>
        <View style={styles.chips}>
          {row.map((cat) => chip(cat, owner(selectedId) === cat.id))}
          <Chip
            label="All"
            accessibilityLabel="All categories"
            active={false}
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

  if (!searchable)
    return (
      <View>
        <View style={styles.chips}>
          {topLevel.map((cat) => chip(cat, selectedId === cat.id))}
          {onAddCategory && (
            <Chip label="+ New" accessibilityLabel="New category" active={false} onPress={onAddCategory} />
          )}
        </View>
        {subcategories}
      </View>
    );

  const search = (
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
                style={withPressed(styles.add)}
              >
                <Text style={styles.addText}>Add a new category</Text>
              </Pressable>
            )}
          </View>
        ) : (
          matches.map((cat, index) => (
            <CategoryRow
              key={cat.id}
              divider={index > 0}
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
          ))
        )}
      </View>
    );
  }

  return (
    <View>
      {search}
      {topLevel.map((cat, index) => (
        <Fragment key={cat.id}>
          <CategoryRow
            divider={index > 0}
            dimmed={dimmed(cat.id)}
            active={selectedId === cat.id}
            name={cat.name}
            icon={cat.icon}
            color={cat.color}
            onPress={() => onPressTopLevel(cat)}
          />
          {cat.id === expandedParentId && subcategories}
        </Fragment>
      ))}
      {onAddCategory && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New category"
          onPress={onAddCategory}
          style={withPressed(styles.add)}
        >
          <Text style={styles.addText}>+ New category</Text>
        </Pressable>
      )}
    </View>
  );
}

/** One category of the whole list: its line icon, its name, and a tick once it is picked. */
function CategoryRow({
  active,
  name,
  icon,
  color,
  onPress,
  hint,
  dimmed,
  divider,
}: {
  active: boolean;
  name: string;
  icon: string;
  color: string;
  onPress: () => void;
  /** A second, quieter line: a search result's parent ("in Travel"). */
  hint?: string;
  dimmed?: boolean;
  /** A rule above it: every row but the first. */
  divider?: boolean;
}) {
  return (
    <Pressable
      style={withPressed(styles.row)}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={hint ? `${name}, ${hint}` : name}
      accessibilityState={{ selected: active }}
    >
      {divider && <View style={styles.rule} />}
      <View style={[styles.body, dimmed && styles.dimmed]}>
        <CategoryIcon name={icon} color={color} size={ROW_ICON} square={ROW_ICON} />
        <View style={styles.words}>
          <Text style={styles.name}>{name}</Text>
          {hint && <Text style={styles.hint}>{hint}</Text>}
        </View>
        {active && <Feather name="check" size={18} color={theme.colors.today} />}
      </View>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    quickLabel: { ...SECTION_TITLE, marginBottom: 10 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 9 },
    chipSlot: { maxWidth: '100%' },
    dimmed: { opacity: theme.opacity.limit },
    row: { minHeight: 48, justifyContent: 'center' },
    rule: {
      position: 'absolute',
      top: 0,
      left: ROW_ICON + ROW_GAP,
      right: 0,
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors.borderSoft,
    },
    body: {
      alignSelf: 'stretch',
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      paddingVertical: 8,
    },
    words: { flex: 1, minWidth: 0 },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    hint: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textMuted },
    search: { marginBottom: 6 },
    noMatch: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textMuted,
      paddingVertical: 8,
    },
    add: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
    addText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    subGroup: { paddingTop: 12, paddingBottom: 6 },
    // Under the row that opened it, on the line its name starts on.
    subInRows: { paddingTop: 0, paddingBottom: 12, paddingLeft: ROW_ICON + ROW_GAP },
    subGroupLabel: {
      fontSize: 12,
      fontFamily: theme.font.bodyMedium,
      color: theme.colors.textMuted,
      marginBottom: 8,
    },
  })
);
