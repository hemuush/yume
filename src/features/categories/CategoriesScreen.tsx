import { ScaleButton } from '@/components/ScaleButton';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { memo, useMemo, useState } from 'react';
import { Keyboard, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { SearchBox } from '@/components/SearchBox';
import { Text } from '@/components/Text';
import { EmptyState } from '@/components/EmptyState';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Category, CategoryKind } from '@/types';
import { theme } from '@/constants/theme';
import { SkyHeader, HeaderSummary } from '@/components/SkyHeader';
import ReanimatedAnimated, { LayoutAnimationConfig } from 'react-native-reanimated';
import { SolidFade } from '@/components/SolidFade';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { pushOnce } from '@/lib/pushOnce';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useStableCallback } from '@/hooks/useStableCallback';
import { AddButton } from '@/components/AddButton';
import { styles } from './categories.styles';
import { CategorySection, MemoCategoryTile, CategoryRows, usesOf } from './CategorySection';
import { categoryAmounts } from './categoryAmounts';
import { CategoriesSheets } from './CategoriesSheets';
import { createCategoriesSheets } from './categoriesSheetsStore';
import { useCategoriesData } from './useCategoriesData';
import { useCategoryActions } from './useCategoryActions';
import { HomeWallpaper } from '@/components/HomeWallpaper';
import { SheetTabs } from '@/components/SheetTabs';
import { SwipeView } from '@/components/SwipeView';
import { groupChildren, searchCategories, topLevelOnly } from '@/lib/categoryTree';
import { CategoriesSkeleton } from '@/components/PageSkeletons';

/** The line under a search result: its parent, and "Income" for an income one (the tabs are not there to say so). */
function contextOf(cat: Category, byId: Map<string, Category>): string | undefined {
  const parent = cat.parentId ? byId.get(cat.parentId)?.name : undefined;
  return [parent, cat.kind === 'income' ? 'Income' : undefined].filter(Boolean).join(' · ') || undefined;
}

// The tiles are drawn again only when their categories change, not for a sheet opening or a tab's panel.
const Section = memo(CategorySection);

export default function CategoriesScreen() {
  const insets = useSafeAreaInsets();
  // The header sits over the page and shrinks as it scrolls.
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('categories');
  // Which sheet is open lives outside React state: opening or closing one does not redraw the tiles behind it.
  const [sheets] = useState(createCategoriesSheets);
  const [showArchived, setShowArchived] = useState(false);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<CategoryKind>('expense');
  const {
    allCategories,
    useCounts,
    monthTotals,
    active: categories,
    archived: archivedCategories,
    expense: expenseCats,
    income: incomeCats,
    loaded,
    hasData,
    loadError,
    reload: load,
  } = useCategoriesData();
  const { onUnarchive, onArchive, onDelete, onManage, onManageArchived } = useCategoryActions({
    sheets,
    allCategories,
    reload: load,
  });

  const visibleCategories = kind === 'expense' ? expenseCats : incomeCats;
  const expenseCount = useMemo(() => topLevelOnly(expenseCats).length, [expenseCats]);
  const incomeCount = useMemo(() => topLevelOnly(incomeCats).length, [incomeCats]);
  const parentCount = kind === 'expense' ? expenseCount : incomeCount;
  const searching = query.trim().length > 0;
  const visible = showArchived ? archivedCategories : visibleCategories;
  // A search looks through both types: what is typed is what you are after, not the tab you happen to be on.
  const matches = useMemo(() => {
    if (!searching) return visible;
    return searchCategories(showArchived ? archivedCategories : [...expenseCats, ...incomeCats], query);
  }, [visible, query, searching, showArchived, archivedCategories, expenseCats, incomeCats]);
  const byId = useMemo(
    () => new Map(allCategories.map((category) => [category.id, category])),
    [allCategories]
  );
  // A found parent counts its subcategories' entries, as its card does.
  const groups = useMemo(() => groupChildren(categories), [categories]);
  // One function for every row, so typing in the search draws again only the rows that changed.
  const { hideAmounts } = usePrivacy();
  const amounts = useMemo(
    () => (monthTotals ? categoryAmounts(allCategories, monthTotals, hideAmounts) : undefined),
    [allCategories, monthTotals, hideAmounts]
  );
  // A category's own page says what it took and holds its entries; ⋯ edits it.
  const openCategory = useStableCallback((category: Category) => {
    Keyboard.dismiss();
    pushOnce(`/category/${category.id}`);
  });
  const openRow = useStableCallback((category: Category) => {
    Keyboard.dismiss();
    if (showArchived) onManageArchived(category);
    else openCategory(category);
  });
  const switchCollection = () => {
    Keyboard.dismiss();
    setQuery('');
    setShowArchived((value) => !value);
    scrollRef.current?.scrollTo?.({ y: 0, animated: false });
  };

  if (!hasData && loadError)
    return <ScreenLoadError title="Categories" message={loadError} onRetry={() => void load()} />;

  if (!loaded && !loadError) {
    return (
      <View style={styles.container}>
        <HomeWallpaper />
        <SkyHeader title="Categories" showBack wallpaper />
        <View style={{ paddingTop: 20 }}>
          <CategoriesSkeleton />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <SkyHeader
        collapse={collapse}
        listInset={headerHeight}
        summary={
          !showArchived && categories.length > 0 ? (
            <HeaderSummary figure={String(expenseCount + incomeCount)} rest="active" />
          ) : undefined
        }
        title="Categories"
        showBack
        wallpaper
        actions={
          !showArchived && parentCount > 0 ? (
            <AddButton
              onPress={() => {
                Keyboard.dismiss();
                sheets.openAdd();
              }}
              label="+ Add"
              accessibilityLabel="Add a category"
            />
          ) : undefined
        }
      />
      <SolidFade style={{ flex: 1 }}>
        <ReanimatedAnimated.ScrollView
          ref={scrollRef}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{
            paddingTop: headerHeight,
            paddingBottom: theme.layout.screenScrollPad + insets.bottom,
          }}
        >
          {loadError && (
            <ScreenLoadError
              title="your categories"
              message={loadError}
              onRetry={() => void load()}
              embedded
            />
          )}
          <View style={styles.screenIntro}>
            {showArchived ? (
              <Text accessibilityRole="header" style={styles.archiveTitle}>
                Archived
              </Text>
            ) : (
              <SheetTabs
                options={[
                  { label: `Expense · ${expenseCount}`, value: 'expense' },
                  { label: `Income · ${incomeCount}`, value: 'income' },
                ]}
                value={kind}
                onChange={(value) => {
                  Keyboard.dismiss();
                  setQuery('');
                  setKind(value);
                }}
              />
            )}
            {showArchived && (
              <ScaleButton
                accessibilityRole="button"
                accessibilityLabel="Show active categories"
                onPress={switchCollection}
                style={styles.collectionAction}
              >
                <Feather name="arrow-left" size={15} color={theme.colors.link} />
                <Text style={styles.collectionActionText}>Active categories</Text>
              </ScaleButton>
            )}
            <View style={styles.searchRow}>
              {((showArchived ? archivedCategories.length : expenseCats.length + incomeCats.length) > 0 ||
                searching) && (
                <View style={styles.categorySearch}>
                  <SearchBox
                    label="Find a category"
                    placeholder={showArchived ? 'Find an archived category' : 'Find a category'}
                    value={query}
                    onChangeText={setQuery}
                  />
                </View>
              )}
              {!showArchived && archivedCategories.length > 0 && (
                <ScaleButton
                  accessibilityRole="button"
                  accessibilityLabel="Show archived categories"
                  accessibilityHint={`${archivedCategories.length} archived`}
                  onPress={switchCollection}
                  style={styles.archivedLink}
                >
                  <Feather name="archive" size={18} color={theme.colors.link} />
                  <Text style={styles.collectionActionText}>{archivedCategories.length}</Text>
                </ScaleButton>
              )}
            </View>
            {searching && matches.length > 0 && (
              <Text accessibilityLiveRegion="polite" style={styles.results}>
                {`${matches.length} ${matches.length === 1 ? 'match' : 'matches'} · ${showArchived ? 'Archived' : 'Expense and income'}`}
              </Text>
            )}
          </View>
          {/* A change of list swaps at once: the old cards would otherwise linger, fading, under the new ones. */}
          {/* A sideways drag on the list moves between Expense and Income, like their tabs. */}
          <SwipeView
            testID="categories-swipe"
            onStep={(dir) => {
              Keyboard.dismiss();
              setKind(dir > 0 ? 'income' : 'expense');
              // Deep in one list, the other one starts at its tabs.
              scrollRef.current?.scrollTo?.({ y: 0, animated: false });
            }}
            canStepForward={kind === 'expense'}
            canStepBack={kind === 'income'}
            off={searching || showArchived}
          >
            <LayoutAnimationConfig key={showArchived ? 'archived' : searching ? 'search' : kind} skipExiting>
              {searching || showArchived ? (
                matches.length > 0 ? (
                  <CategoryRows
                    searching={searching}
                    items={matches}
                    renderRow={(cat) => (
                      <MemoCategoryTile
                        category={cat}
                        context={contextOf(cat, byId)}
                        uses={usesOf(useCounts, cat, groups.get(cat.id) ?? [])}
                        amount={showArchived ? undefined : amounts?.get(cat.id)}
                        opens={!showArchived}
                        onPress={openRow}
                        onLongPress={showArchived ? onManageArchived : onManage}
                      />
                    )}
                  />
                ) : (
                  <View accessibilityLiveRegion="polite">
                    <EmptyState
                      scene={searching ? 'search' : 'clear'}
                      title={searching ? `No matches for “${query.trim()}”` : 'No archived categories'}
                      subtitle={searching ? 'Try part of a name.' : undefined}
                    />
                  </View>
                )
              ) : parentCount > 0 ? (
                <Section
                  cats={visibleCategories}
                  useCounts={useCounts}
                  amounts={amounts}
                  onAddSub={sheets.addUnder}
                  onOpen={openCategory}
                  onEdit={sheets.edit}
                  onManage={onManage}
                />
              ) : (
                <EmptyState title={`No ${kind} categories yet`}>
                  <PrimaryButton
                    title="Add a category"
                    compact
                    onPress={() => {
                      Keyboard.dismiss();
                      sheets.openAdd();
                    }}
                  />
                </EmptyState>
              )}
            </LayoutAnimationConfig>
          </SwipeView>
        </ReanimatedAnimated.ScrollView>
      </SolidFade>

      <CategoriesSheets
        sheets={sheets}
        allCategories={allCategories}
        kind={kind}
        onManage={onManage}
        onArchive={onArchive}
        onUnarchive={onUnarchive}
        onDelete={onDelete}
        reload={load}
      />
    </View>
  );
}
