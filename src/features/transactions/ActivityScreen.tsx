import {
  type ComponentProps,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react';
import { View, Keyboard, RefreshControl, type FlatListInstance, type TextInputInstance } from 'react-native';
import ReanimatedAnimated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useIsFocused } from 'expo-router';
import { pushOnce } from '@/lib/pushOnce';
import { useUndoToastLift } from '@/components/UndoToast';
import { HeaderIconButton } from '@/components/AppHeader';
import { formatMoney, formatMoneyDisplay } from '@/lib/money';
import { ModalSheet } from '@/components/ModalSheet';
import { PeriodPicker } from '@/components/PeriodPicker';
import { FormError } from '@/components/FormError';
import { ShowMoreButton } from '@/components/ShowMoreButton';
import { SolidFade } from '@/components/SolidFade';
import { pullRefreshColors } from '@/components/pullRefreshColors';
import { theme } from '@/constants/theme';
import { setDayOrder } from '@/db/ledger';
import type { Transaction } from '@/types';
import { PeriodButton } from '@/features/home/MonthPill';
import { SkyHeader } from '@/components/SkyHeader';
import { useStacked } from '@/hooks/useStacked';
import { privateComparison } from '@/lib/privateSummary';
import type { SpendBar } from './spendChart';
import { ACTIVITY_ADD_SPACE, ActivityAddButton } from './ActivityAddButton';
import { ActivityBanners } from './ActivityBanners';
import { ActivityDay } from './ActivityDay';
import { ActivityDayBar, ActivityShowAll } from './ActivityDayBar';
import { ActivityDragHint } from './ActivityDragHint';
import { ActivityEmpty } from './ActivityEmpty';
import { ActivityFilterChips, SearchStatus } from './ActivityFilterChips';
import { ActivityHero } from './ActivityHero';
import { ActivityListEnd } from './ActivityListEnd';
import { ActivitySplit } from './ActivitySplit';
import { spendSplit } from './spendSplit';
import { ActivityPeriodBar } from './ActivityPeriodBar';
import { stripDaysOf, weekAverageMinor } from './ActivityWeekStrip';
import { ActivityPicture } from './ActivityPicture';
import { ActivitySearchBar } from './ActivitySearchBar';
import { FilterModal } from './FilterModal';
import { TransactionDetailModal } from './TransactionDetailModal';
import { ActivityInsights } from './ActivityInsights';
import { TransactionsSkeleton } from './TransactionsSkeleton';
import { dailySpendMap } from './dailySpend';
import { SEARCH_MIN_CHARS, SEARCH_RESULT_LIMIT } from './searchLimits';
import { createStackStore } from './stackStore';
import { styles } from './transactions.styles';
import {
  weekContaining,
  groupByDate,
  periodHeading,
  filterActivity,
  groupWithNotes,
  searchSuggestionsFor,
  type ValueNote,
} from './transactions.helpers';
import { useActivityBillDays } from './useActivityBillDays';
import { useActivityChart } from './useActivityChart';
import { useActivityFigures } from './useActivityFigures';
import { useActivityFilters } from './useActivityFilters';
import { useActivityLedger } from './useActivityLedger';
import { useActivityLinks, useActivityRoute } from './useActivityLinks';
import { useActivityNames } from './useActivityNames';
import { useActivityPeriod } from './useActivityPeriod';
import { useActivityRefresh } from './useActivityRefresh';
import { useActivitySearch } from './useActivitySearch';
import { useDayPick } from './useDayPick';
import { useLastEntryDay } from './useLastEntryDay';
import { useEntrySelection } from './useEntrySelection';
import { SELECTION_BAR_SPACE, SelectionBar } from './SelectionBar';
import { useListTurn } from './useListTurn';
import { useValueNotes } from './useValueNotes';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { useScrollToTopOnChange } from '@/hooks/useScrollToTopOnChange';
import { useSwipeDrag } from '@/hooks/useSwipeDrag';
import { savingsAccountIdsOf } from '@/lib/account';
import { toLocalIsoDate, parseLocalIsoDate } from '@/lib/date';
import { longMonth, weekdayDayMonth } from '@/lib/dateLabels';
import { haptics } from '@/lib/haptics';
import { investmentIdsOf } from '@/lib/investment';
import { useStableSet } from '@/lib/stableData';
import { usePrivacy } from '@/theme/PrivacyContext';

// Prefetch mounts the list offscreen. Only the frame observes focus so the entrance plays on the first arrival,
// without rebuilding the list, card or calendar. Coming back to the tab does not play it again.
function ActivityListFrame(props: ComponentProps<typeof SolidFade>) {
  const focused = useIsFocused();
  const [arrived, setArrived] = useState(focused);
  if (focused && !arrived) setArrived(true);
  return <SolidFade {...props} play={arrived} coverColor={theme.colors.home.background} />;
}

const NO_BARS: SpendBar[] = [];

export default function TransactionsScreen() {
  const insets = useSafeAreaInsets();
  // Activity's top stands the week beside the figure unless the phone is narrow or the text large (see ActivityHero).
  const stackedTop = useStacked();
  const { hideAmounts } = usePrivacy();
  const {
    transactions,
    accounts,
    categories,
    comparison,
    comparisonFailed,
    comparisonPending,
    loadError,
    loadedPeriod,
    load,
  } = useActivityLedger();
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const linkParams = useActivityRoute();
  const lastEntry = useLastEntryDay();
  const period = useActivityPeriod(linkParams.monthAnchor, lastEntry);
  const { todayDate, today, anchor, week, viewScope, direction, atLast } = period;
  const { fromDate: rangeFromDate, toDate: rangeToDate, stepBack, stepForward } = period;
  const filters = useActivityFilters();
  const { categoryIds: filterCategoryIds, accountIds: filterAccountIds, label: filterLabel } = filters;
  const [monthPickerVisible, setMonthPickerVisible] = useState(false);
  const [filterVisible, setFilterVisible] = useState(false);
  const [insightsVisible, setInsightsVisible] = useState(false);
  const search = useActivitySearch(hideAmounts);
  const searching = search.active;
  const searchField = useRef<TextInputInstance>(null);
  const pickSearch = (query: string) => {
    search.setQuery(query);
    if (query) Keyboard.dismiss();
    else searchField.current?.focus();
  };
  // Stable, so effects and callbacks can list them without listing the whole `search` object.
  const { close: closeSearch, refresh: refreshSearch, remember: rememberSearch } = search;
  // The header sits over the list and shrinks as it scrolls.
  const { collapse, headerHeight, scrollHandler, scrollRef } =
    useCollapsingHeader<FlatListInstance>('activity');
  // Which stacked lines ("Food & Dining ×5") are open lives here, not in TimelineDay: FlatList unmounts
  // off-screen rows, and local state there would silently close a stack the user opened. It is not React state:
  // opening a stack then re-renders that one line instead of this screen and the whole day.
  const [stacks] = useState(createStackStore);
  const listTurn = useListTurn(
    loadedPeriod.fromDate ? `${loadedPeriod.scope}:${loadedPeriod.fromDate}` : '',
    direction
  );
  // Counts the times Home asked for this week as new (see useActivityLinks).
  const [freshOpens, setFreshOpens] = useState(0);
  const openFresh = useCallback(() => setFreshOpens((n) => n + 1), []);
  // A link can open Activity already filtered, on a month, on one entry or on this week (see useActivityLinks).
  useActivityLinks({
    onFresh: openFresh,
    linkParams,
    accountsLoaded: accounts.length > 0,
    closeSearch,
    setFilterType: filters.setType,
    setFilterCategoryIds: filters.setCategoryIds,
    setFilterAccountIds: filters.setAccountIds,
    setFilterLabel: filters.setLabel,
    setDirection: period.setDirection,
    setAnchor: period.setAnchor,
    setViewScope: period.setViewScope,
    setDetailTx,
  });

  // A drag on the period pill or the spent figure moves it with the finger and steps the period like the
  // chevrons; `atLast` mirrors the forward button's guard, so swiping past the last week/month with anything bounces
  // back.
  const periodSwipeKey = `${viewScope}:${toLocalIsoDate(anchor)}:${searching}`;
  const periodSwipe = useSwipeDrag(
    (dir) => (dir < 0 ? stepBack(false) : stepForward(false)),
    !atLast,
    true,
    periodSwipeKey
  );

  // Sets, labels and currencies the days of the list read, kept the same object while their content is: an account's
  // balance moves with every entry, and anything rebuilt around the whole account redrew every day after each edit.
  const investmentIds = useStableSet(useMemo(() => investmentIdsOf(accounts), [accounts]));
  const openInvestments = useCallback(() => pushOnce('/investments'), []);
  const wantsNotes = filters.type === 'invest' && !searching;
  const valueNotes = useValueNotes({
    wanted: wantsNotes,
    fromDate: rangeFromDate,
    toDate: rangeToDate,
    transactions,
    loadedPeriod,
    accountIds: filterAccountIds,
  });
  const filteredTransactions = useMemo(
    () =>
      filterActivity(
        transactions,
        {
          type: filters.type,
          categoryIds: filterCategoryIds,
          accountIds: filterAccountIds,
          expenseLabel: filterLabel,
        },
        categories,
        investmentIds
      ),
    [transactions, filters.type, filterCategoryIds, filterAccountIds, filterLabel, categories, investmentIds]
  );

  // Chart/headline show the real unfiltered period (only the rows follow Filter; hidden savings &
  // investment categories stay out). Week = bar per day; month = bar per week, as 28-31 bars crowded.
  const accountsById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoriesById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const { chartTransactions, narrowedTransactions, hasSpendFilters, bars } = useActivityChart({
    transactions,
    accountsById,
    categoriesById,
    categories,
    investmentIds,
    hideAmounts,
    loadedPeriod,
    today,
    filterCategoryIds,
    filterAccountIds,
    filterLabel,
  });

  const requestedHeading = periodHeading({ scope: viewScope, week, anchor, today: todayDate });
  const groupedDays = useMemo<{ date: string; items: Transaction[]; notes?: ValueNote[] }[]>(() => {
    const days = groupByDate(filteredTransactions);
    return wantsNotes ? groupWithNotes(days, valueNotes.notes) : days;
  }, [filteredTransactions, wantsNotes, valueNotes.notes]);

  const periodPending =
    loadedPeriod.fromDate !== rangeFromDate ||
    loadedPeriod.toDate !== rangeToDate ||
    loadedPeriod.scope !== viewScope;
  const loadedAnchor = loadedPeriod.fromDate ? parseLocalIsoDate(loadedPeriod.fromDate) : anchor;
  const heading = loadedPeriod.fromDate
    ? periodHeading({
        scope: loadedPeriod.scope,
        week: weekContaining(loadedAnchor),
        anchor: loadedAnchor,
        today: todayDate,
      })
    : requestedHeading;
  // A new period opens at its top: the list keeps its offset when its data is replaced, so picking a month from the
  // shrunk header would otherwise land mid-way down it with the Spent strip out of view.
  useScrollToTopOnChange(
    scrollRef,
    loadedPeriod.fromDate ? `${loadedPeriod.scope}-${loadedPeriod.fromDate}` : `${viewScope}-${rangeFromDate}`
  );
  const dayPick = useDayPick({
    loadedPeriod,
    today,
    searching,
    days: groupedDays,
    periodKey: `${viewScope}:${rangeFromDate}:${rangeToDate}`,
  });
  const { selectedDay, toggleDay } = dayPick;
  const { reload, refreshing, pullToRefresh } = useActivityRefresh({
    load,
    fromDate: rangeFromDate,
    toDate: rangeToDate,
    viewScope,
    syncDay: period.syncDay,
    refreshSearch,
  });

  const openFromSearch = useCallback(
    (tx: Transaction) => {
      Keyboard.dismiss();
      rememberSearch(search.query);
      setDetailTx(tx);
    },
    [rememberSearch, search.query]
  );

  const searchGroupedDays = useMemo(() => groupByDate(search.results), [search.results]);
  // The calendar (or the week's columns) picks one day, and the list shows it; "Show full month" shows the whole period.
  const dailyTotals = useMemo(
    () => dailySpendMap(narrowedTransactions, loadedPeriod.fromDate, loadedPeriod.toDate),
    [narrowedTransactions, loadedPeriod.fromDate, loadedPeriod.toDate]
  );
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const displayedGroups = useMemo<typeof groupedDays>(() => {
    if (searching) return searchGroupedDays;
    return selectedDay ? groupedDays.filter((group) => group.date === selectedDay) : groupedDays;
  }, [searching, searchGroupedDays, selectedDay, groupedDays]);

  const selection = useEntrySelection(displayedGroups);
  const [barSpace, setBarSpace] = useState(SELECTION_BAR_SPACE);
  const selectedEntries = useMemo(() => {
    const picked = new Set(selection.ids);
    return displayedGroups.flatMap((group) => group.items.filter((tx) => picked.has(tx.id)));
  }, [selection.ids, displayedGroups]);

  // Two swipes: the top block (header, hero card, week strip or calendar) steps the week or month; the list below steps
  // one day at a time, inside the period on show (at its first or last day it springs back).
  const listSwipe = useSwipeDrag(
    dayPick.stepDay,
    dayPick.canStepForward,
    dayPick.canStepBack,
    `${periodSwipeKey}:${selectedDay}:${dragging}`
  );

  // Days can be arranged by hand, but only on the plain list: a search or filter shows
  // part of a day, and its order would be saved over the whole day.
  const canReorder = !searching && !periodPending && filters.none && !selection.on;
  // Reads the period at the time of the call, so this stays the same function as the period changes: a new one
  // would make every day of the list redraw.
  const shown = useRef({ fromDate: rangeFromDate, toDate: rangeToDate, scope: viewScope });
  useEffect(() => {
    shown.current = { fromDate: rangeFromDate, toDate: rangeToDate, scope: viewScope };
  }, [rangeFromDate, rangeToDate, viewScope]);
  const reorderDay = useCallback(
    async (date: string, orderedIds: string[]) => {
      await setDayOrder(date, orderedIds);
      const now = shown.current;
      await load({ fromDate: now.fromDate, toDate: now.toDate }, now.scope);
    },
    [load]
  );

  const { accountName, accountCurrency, categoryName, categoryPathName } = useActivityNames(
    accounts,
    categoriesById
  );
  const savingsAccountIds = useStableSet(useMemo(() => savingsAccountIdsOf(accounts), [accounts]));
  const searchSuggestions = useMemo(
    () => searchSuggestionsFor(transactions, categoriesById, savingsAccountIds),
    [transactions, categoriesById, savingsAccountIds]
  );

  // Before the first successful load only (`loadError` set falls through to the inline error banner), the
  // list area shows the skeleton so "Nothing logged this month" doesn't flash before the data arrives. The
  // header stays the same one throughout, so nothing jumps when the data lands.
  const firstLoad = !loadedPeriod.fromDate && !loadError;

  const narrowedTo = !hasSpendFilters
    ? null
    : filterAccountIds.length > 0 || filterLabel
      ? 'matching entries'
      : filterCategoryIds.length === 1
        ? categoryName(filterCategoryIds[0])
        : `${filterCategoryIds.length} categories`;
  const comparisonUnavailable = comparisonFailed && !comparisonPending;
  // Home's "See all" opens the week as new: no picked day, open calendar or ticked rows left from last time.
  const startOver = useEffectEvent(() => {
    dayPick.showAll();
    setCalendarOpen(false);
    selection.stop();
    scrollRef.current?.scrollToOffset({ offset: 0, animated: false });
  });
  useEffect(() => {
    if (freshOpens > 0) startOver();
  }, [freshOpens]);
  // The Add button steps aside while searching, ticking rows or moving one.
  const showAdd = !searching && !selection.on && !dragging;
  useUndoToastLift(useIsFocused() && showAdd ? ACTIVITY_ADD_SPACE : 0);
  // Dots on the open calendar for this month's bills, as on Home's ring.
  const billDays = useActivityBillDays({
    month:
      calendarOpen &&
      loadedPeriod.scope === 'month' &&
      loadedPeriod.fromDate.slice(0, 7) === today.slice(0, 7)
        ? today.slice(0, 7)
        : null,
    accounts,
    categories,
    investmentIds,
    hideAmounts,
    transactions,
  });
  const { spentMinor, incomeMinor, expenseChangeMinor, compareLabel, periodIsCurrent } = useActivityFigures({
    comparison,
    comparisonPending,
    comparisonFailed,
    hideAmounts,
    loadedPeriod,
    today,
    narrowedTransactions,
    narrowedTo,
  });
  // What Insights sets against the period before: the same private totals as the figure, and nothing while unsettled.
  const insightsComparison = useMemo(
    () => (comparisonPending || comparisonFailed ? null : privateComparison(comparison, hideAmounts)),
    [comparison, comparisonPending, comparisonFailed, hideAmounts]
  );
  // Of the whole period, whatever is filtered, so another category can be picked from here. Left out with amounts
  // hidden, as the week's shape is.
  const split = useMemo(
    () =>
      hideAmounts || !loadedPeriod.fromDate
        ? null
        : spendSplit(chartTransactions, categoriesById, loadedPeriod.fromDate, loadedPeriod.toDate, today),
    [hideAmounts, chartTransactions, categoriesById, loadedPeriod, today]
  );
  const onlyCategory = filterCategoryIds.length === 1 ? filterCategoryIds[0] : null;
  const { type: filterType, setType, setCategoryIds } = filters;
  const pickCategory = useCallback(
    (id: string) => {
      // Income, transfers and investments have no spending categories, so picking one shows all types again.
      if (filterType !== 'all' && filterType !== 'expense') setType('all');
      setCategoryIds((ids) => (ids.length === 1 && ids[0] === id ? [] : [id]));
    },
    [filterType, setType, setCategoryIds]
  );
  // Header measurements and navigation context changes must not rebuild the
  // calendar and every day button while the tab indicator is moving.
  const summary = useMemo(
    () =>
      !!loadedPeriod.fromDate && (
        <ActivityHero
          periodKey={`${loadedPeriod.scope}-${loadedPeriod.fromDate}`}
          direction={direction}
          spentMinor={spentMinor}
          entryCount={narrowedTransactions.length}
          expenseChangeMinor={expenseChangeMinor}
          compareLabel={compareLabel}
          viewScope={loadedPeriod.scope}
          current={periodIsCurrent}
          coming={loadedPeriod.fromDate > today}
          narrowedTo={narrowedTo}
          calendarOpen={calendarOpen}
          selectedDateLabel={selectedDay ? weekdayDayMonth(selectedDay) : undefined}
          onToggleCalendar={() => setCalendarOpen((open) => !open)}
          averageMinor={
            loadedPeriod.scope === 'week' ? weekAverageMinor(stripDaysOf(bars, dailyTotals), hideAmounts) : 0
          }
          onInsights={() => {
            haptics.tap();
            setInsightsVisible(true);
          }}
          footer={
            split
              ? (insights) => (
                  <ActivitySplit
                    split={split}
                    categoriesById={categoriesById}
                    picked={onlyCategory}
                    onPick={pickCategory}
                    trailing={insights}
                  />
                )
              : undefined
          }
        >
          <ActivityPicture
            scope={loadedPeriod.scope}
            periodKey={`${loadedPeriod.scope}-${loadedPeriod.fromDate}`}
            fromDate={loadedPeriod.fromDate}
            toDate={loadedPeriod.toDate}
            today={today}
            daily={dailyTotals}
            bars={bars}
            selected={selectedDay}
            hideAmounts={hideAmounts}
            billDays={billDays}
            onSelect={(date) => {
              toggleDay(date);
              setCalendarOpen(false);
            }}
            onStep={(dir) => (dir < 0 ? stepBack(false) : stepForward(false))}
            canForward={!atLast}
            compact={!stackedTop}
          />
        </ActivityHero>
      ),
    [
      loadedPeriod,
      direction,
      spentMinor,
      narrowedTransactions.length,
      expenseChangeMinor,
      compareLabel,
      periodIsCurrent,
      narrowedTo,
      calendarOpen,
      toggleDay,
      selectedDay,
      split,
      categoriesById,
      onlyCategory,
      pickCategory,
      today,
      dailyTotals,
      bars,
      hideAmounts,
      stepBack,
      stepForward,
      atLast,
      billDays,
      stackedTop,
    ]
  );
  const jumpToToday = () => {
    period.goToToday();
    setMonthPickerVisible(false);
  };
  return (
    <View style={styles.container}>
      <PeriodPicker
        visible={monthPickerVisible}
        onClose={() => setMonthPickerVisible(false)}
        today={todayDate}
        lastDay={period.lastDay}
        selected={{ kind: 'month', year: anchor.getFullYear(), month: anchor.getMonth() }}
        onPickMonth={(y, m) => {
          period.pickMonth(y, m);
          setMonthPickerVisible(false);
        }}
        onCurrent={jumpToToday}
        weeks={{
          monthLabel: longMonth(toLocalIsoDate(anchor)),
          ranges: week.ranges,
          index: viewScope === 'week' ? week.index : null,
          onPick: (start) => {
            period.pickWeek(start);
            setMonthPickerVisible(false);
          },
        }}
      />

      <FilterModal
        visible={filterVisible}
        categories={categories}
        accounts={accounts}
        filter={{
          type: filters.type,
          categoryIds: filterCategoryIds,
          accountIds: filterAccountIds,
          expenseLabel: filterLabel,
        }}
        onClose={() => setFilterVisible(false)}
        countFor={(next) => filterActivity(transactions, next, categories, investmentIds).length}
        onApply={(next) => {
          filters.apply(next);
          setFilterVisible(false);
        }}
      />

      {/* The header and list share one inset. Their combined spacing is correct even before onLayout. */}
      <SkyHeader
        title="Activity"
        showBack
        collapse={collapse}
        listInset={headerHeight}
        wallpaper
        backdropColor={theme.colors.home.background}
        collapsedAccessory={
          searching ? undefined : (
            <PeriodButton
              label={heading.title}
              sub={loadedPeriod.fromDate ? formatMoneyDisplay(spentMinor) : undefined}
              accessibilityLabel={`${heading.title}${loadedPeriod.fromDate ? `, ${formatMoney(spentMinor)} spent` : ''}. Pick a period`}
              onPress={() => setMonthPickerVisible(true)}
            />
          )
        }
        actions={
          <>
            {(selection.on || displayedGroups.some((group) => group.items.length > 0)) && (
              <HeaderIconButton
                icon={selection.on ? 'check' : 'check-square'}
                onPress={selection.on ? selection.stop : selection.start}
                label={selection.on ? 'Done selecting' : 'Select entries'}
              />
            )}
            <HeaderIconButton
              icon={searching ? 'x' : 'search'}
              onPress={searching ? closeSearch : search.open}
              label={searching ? 'Close search' : 'Search entries'}
            />
          </>
        }
      >
        {searching ? (
          <ActivitySearchBar
            inputRef={searchField}
            query={search.query}
            onChangeQuery={search.setQuery}
            onSubmit={() => rememberSearch(search.query)}
            onClear={() => pickSearch('')}
          />
        ) : (
          <ActivityPeriodBar
            heading={heading}
            updating={!firstLoad && periodPending && !loadError}
            scope={viewScope}
            atLast={atLast}
            swipe={periodSwipe}
            onStepBack={() => stepBack()}
            onStepForward={() => stepForward()}
            onPickMonth={() => setMonthPickerVisible(true)}
            onScope={period.changeScope}
          />
        )}
      </SkyHeader>

      <View style={styles.listArea}>
        {firstLoad ? (
          <View style={{ paddingTop: headerHeight }}>
            <TransactionsSkeleton scope={viewScope} />
          </View>
        ) : (
          // The day swipe listens here (below the week block, whose own swipe is asked first), but only the entries move:
          // see `listSwipe.dragStyle` on the entries below. Nothing else on the screen follows this finger.
          <ActivityListFrame
            style={styles.listFill}
            {...(searching || !selectedDay || dragging ? {} : listSwipe.panHandlers)}
          >
            <ReanimatedAnimated.FlatList
              // A search result opens on the first tap, even with the keyboard up.
              keyboardShouldPersistTaps="handled"
              // Scrolling the results puts the keyboard away, so the lower entries are not hidden behind it.
              keyboardDismissMode={searching ? 'on-drag' : 'none'}
              ref={scrollRef}
              onScroll={scrollHandler}
              scrollEventThrottle={16}
              scrollEnabled={!dragging}
              // Search results are a lookup, not a period: nothing to reload there.
              refreshControl={
                <RefreshControl
                  // Off, not absent: taking the control away would build the whole list again on Android.
                  enabled={!dragging && !searching}
                  refreshing={refreshing}
                  onRefresh={pullToRefresh}
                  {...pullRefreshColors()}
                  // Android draws the spinner at the list's top edge, which is under the header.
                  progressViewOffset={headerHeight}
                />
              }
              data={displayedGroups}
              keyExtractor={(group) => group.date}
              // Each row is a whole day, so mount only a few at first and keep the window small. A short batch every
              // 50 ms keeps each frame light while scrolling.
              initialNumToRender={4}
              maxToRenderPerBatch={2}
              updateCellsBatchingPeriod={50}
              windowSize={5}
              contentContainerStyle={{
                // Under the header; search results have no headline above them, so keep the first day off the bar.
                paddingTop: headerHeight + (searching ? 14 : 0),
                paddingBottom:
                  theme.layout.screenScrollPad +
                  insets.bottom +
                  (selection.on ? barSpace : 0) +
                  (showAdd ? ACTIVITY_ADD_SPACE : 0),
              }}
              ListHeaderComponent={
                searching ? (
                  <SearchStatus
                    query={search.trimmed}
                    minChars={SEARCH_MIN_CHARS}
                    loading={search.loading}
                    failed={search.failed}
                    onRetry={() => search.run(search.trimmed)}
                    resultCount={search.results.length}
                    capped={search.capped}
                    limit={SEARCH_RESULT_LIMIT}
                    totals={search.totals}
                    suggestions={searchSuggestions}
                    recent={search.recent}
                    onPick={pickSearch}
                    onClearRecent={search.clearRecent}
                  />
                ) : (
                  <>
                    <ActivityBanners
                      loadError={loadError}
                      comparisonFailed={comparisonUnavailable}
                      notesFailed={valueNotes.failed}
                      onRetry={() => void reload()}
                      onRetryNotes={valueNotes.retry}
                    />
                    {summary}

                    <ActivityFilterChips
                      onOpenFilters={() => setFilterVisible(true)}
                      filterCount={filters.count}
                      filterType={filters.type}
                      onFilterType={(value) => filters.changeType(value, categoriesById)}
                      categoryIds={filterCategoryIds}
                      accountIds={filterAccountIds}
                      expenseLabel={filterLabel}
                      onRemoveLabel={() => filters.setLabel(undefined)}
                      categoryName={categoryPathName}
                      accountName={accountName}
                      onRemoveCategory={(id) => filters.setCategoryIds((ids) => ids.filter((x) => x !== id))}
                      onRemoveAccount={(id) => filters.setAccountIds((ids) => ids.filter((x) => x !== id))}
                      onClearAll={filters.clear}
                    />

                    {selectedDay && (
                      <ActivityDayBar
                        label={weekdayDayMonth(selectedDay)}
                        empty={displayedGroups.length === 0 && groupedDays.length > 0}
                        filtered={!filters.none}
                        spentMinor={dailyTotals.get(selectedDay) ?? null}
                        hideAmounts={hideAmounts}
                        onPrev={dayPick.canStepBack ? () => dayPick.stepDay(-1) : undefined}
                        onNext={dayPick.canStepForward ? () => dayPick.stepDay(1) : undefined}
                      >
                        <ActivityShowAll
                          scope={loadedPeriod.scope}
                          periodTitle={heading.title}
                          onShowAll={dayPick.showAll}
                        />
                      </ActivityDayBar>
                    )}

                    <ActivityEmpty
                      hasAccounts={accounts.length > 0}
                      hasEntries={transactions.length > 0}
                      hasDays={groupedDays.length > 0}
                      loadFailed={!!loadError}
                      loadedPeriod={loadedPeriod}
                      periodIsCurrent={periodIsCurrent}
                      periodTitle={heading.title}
                      todayDate={todayDate}
                      onClearFilters={filters.clear}
                      onGoToToday={jumpToToday}
                    />
                  </>
                )
              }
              ListFooterComponent={
                searching ? (
                  search.capped && !search.loading ? (
                    <>
                      <FormError
                        message={search.moreFailed ? 'Couldn’t load more. Try again.' : null}
                        style={styles.searchMoreError}
                      />
                      <ShowMoreButton
                        count={Math.min(
                          SEARCH_RESULT_LIMIT,
                          Math.max(1, (search.totals?.count ?? Infinity) - search.results.length)
                        )}
                        onPress={() => void search.showMore(search.trimmed)}
                      />
                    </>
                  ) : undefined
                ) : selectedDay || displayedGroups.length === 0 ? undefined : (
                  <ActivityListEnd
                    count={filteredTransactions.length}
                    scope={loadedPeriod.scope}
                    current={periodIsCurrent}
                    onBefore={() => {
                      // The button has already ticked.
                      stepBack(false);
                      scrollRef.current?.scrollToOffset({ offset: 0, animated: false });
                    }}
                  />
                )
              }
              renderItem={({ item: group }) => (
                <ActivityDay
                  date={group.date}
                  today={today}
                  yesterday={period.yesterday}
                  todayDate={todayDate}
                  searching={searching}
                  turn={listTurn}
                  dragStyle={listSwipe.dragStyle}
                  hideHeading={selectedDay != null}
                  items={group.items}
                  categories={categories}
                  accountCurrency={accountCurrency}
                  accountName={accountName}
                  categoryName={categoryName}
                  onPressTx={selection.on ? selection.toggle : searching ? openFromSearch : setDetailTx}
                  ticked={selection.ticked}
                  savingsAccountIds={savingsAccountIds}
                  investmentIds={investmentIds}
                  notes={group.notes}
                  onPressNote={openInvestments}
                  stacks={stacks}
                  onReorder={canReorder ? reorderDay : undefined}
                  onDragActive={setDragging}
                  selected={!searching && dayPick.inSelectedBar(group.date)}
                />
              )}
            />
          </ActivityListFrame>
        )}
      </View>

      {selection.on && (
        <SelectionBar
          selected={selectedEntries}
          allTicked={selection.allTicked}
          onToggleAll={selection.toggleAll}
          onDone={selection.stop}
          onHeight={setBarSpace}
          accounts={accounts}
          categories={categories}
          bottom={insets.bottom + 12}
        />
      )}

      {dragging && <ActivityDragHint bottom={insets.bottom + 12} />}
      {showAdd && <ActivityAddButton bottom={insets.bottom + 12} />}

      <ModalSheet
        visible={insightsVisible}
        onClose={() => setInsightsVisible(false)}
        title="Insights"
        subtitle={heading.title}
        // Several tiles, so it scrolls rather than grow past a short phone.
        scrollable
      >
        <ActivityInsights
          periodKey={`${loadedPeriod.scope}-${loadedPeriod.fromDate}`}
          direction={direction}
          viewScope={loadedPeriod.scope}
          fromDate={loadedPeriod.fromDate}
          toDate={loadedPeriod.toDate}
          today={today}
          expenseMinor={spentMinor}
          incomeMinor={incomeMinor}
          comparison={insightsComparison}
          compareLabel={compareLabel}
          daily={dailyTotals}
          // A week's days are on Activity itself; a month's weeks are only here.
          bars={loadedPeriod.scope === 'month' ? bars : NO_BARS}
          // Picking a week answers in the list: the sheet steps aside first so it is in view.
          onPressDay={(key) => {
            if (dayPick.pickBar(key)) setInsightsVisible(false);
          }}
          selectedKey={dayPick.selectedBar}
          narrowedTo={narrowedTo}
          hideAmounts={hideAmounts}
          onOpenReport={() => {
            setInsightsVisible(false);
            router.navigate({
              pathname: '/reports',
              params:
                loadedPeriod.scope === 'month' && periodIsCurrent
                  ? { month: '0' }
                  : { from: loadedPeriod.fromDate, to: loadedPeriod.toDate },
            });
          }}
        />
      </ModalSheet>

      <TransactionDetailModal
        tx={detailTx}
        accounts={accounts}
        categories={categories}
        onClose={() => setDetailTx(null)}
        onEdit={(tx) => {
          setDetailTx(null);
          pushOnce(`/add-transaction?id=${tx.id}`);
        }}
        onChanged={async () => {
          setDetailTx(null);
          await reload();
          if (searching) await search.run(search.trimmed);
        }}
      />
    </View>
  );
}
