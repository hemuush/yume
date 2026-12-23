import { ScreenLoadError } from '@/components/ScreenLoadError';
import { Appear } from '@/components/Appear';
import { PrimaryButton } from '@/components/PrimaryButton';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { usePullRefresh } from '@/hooks/usePullRefresh';
import { Pressable, View, RefreshControl } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { withPressed } from '@/lib/pressed';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BudgetProgress } from '@/db/budgets';
import { usePrivacy } from '@/theme/PrivacyContext';
import { theme } from '@/constants/theme';
import { SkyHeader, HeaderSummary } from '@/features/home/SkyHeader';
import ReanimatedAnimated from 'react-native-reanimated';
import { SolidFade } from '@/components/SolidFade';
import { formatMoney } from '@/lib/money';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { AddButton } from '@/components/AddButton';
import { EmptyState } from '@/components/EmptyState';
import { CardRowsSkeleton, SummarySkeleton } from '@/components/ListSkeleton';
import { BudgetGrid } from '@/features/budgets/BudgetGrid';
import { BudgetsHero } from '@/features/budgets/BudgetsHero';
import { BudgetsSheets } from '@/features/budgets/BudgetsSheets';
import { LapsedBudgetsCard } from '@/features/budgets/LapsedBudgetsCard';
import { BudgetsStart, type StartItem } from '@/features/budgets/BudgetsStart';
import { QuietRows } from '@/features/budgets/QuietRows';
import { budgetBoard, giversFor } from '@/features/budgets/budgetForecast';
import { budgetCategories } from '@/features/budgets/budgetCategories';
import {
  everydaySuggestions,
  monthsBefore,
  monthTotals,
  unbudgetedSpend,
  usualSpend,
} from '@/features/budgets/budgetHistory';
import { createBudgetsSheets } from '@/features/budgets/budgetsSheetsStore';
import { styles } from '@/features/budgets/budgets.styles';
import { useBudgetActions } from '@/features/budgets/useBudgetActions';
import { useBudgetsData } from '@/features/budgets/useBudgetsData';
import { useToday } from '@/features/budgets/useToday';
import { HomeWallpaper } from '@/features/home/HomeWallpaper';
import { showAlert } from '@/components/AppDialog';

// The hero and the lapsed card compare their props by identity, so a reload that changed neither leaves them be.
const Hero = memo(BudgetsHero);
const Lapsed = memo(LapsedBudgetsCard);

export default function BudgetsWorkspace() {
  const insets = useSafeAreaInsets();
  // The header sits over the page and shrinks as it scrolls.
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('budgets');
  const { hideAmounts } = usePrivacy();
  // Which sheet is open is kept outside React state, so opening or closing one does not redraw the page behind it.
  const [sheets] = useState(createBudgetsSheets);

  const today = useToday();
  const periodMonth = today.slice(0, 7);
  const {
    budgets,
    lapsed,
    categories,
    accounts,
    spend,
    loaded,
    hasData,
    loadError,
    reload: load,
  } = useBudgetsData(periodMonth, hideAmounts);
  const pull = usePullRefresh(load, headerHeight);
  const { busy, continuingId, continuingAll, onContinue, onContinueAll, onDelete, onStart, onMoved, isBusy } =
    useBudgetActions({ periodMonth, lapsed, reload: load });

  const { budget: budgetId, add } = useLocalSearchParams<{
    budget?: string;
    add?: string;
  }>();
  useEffect(() => {
    if (!loaded || loadError || (!budgetId && add !== '1')) return;
    const selected = budgets.find((item) => item.budget.id === budgetId);
    if (add === '1' || selected) {
      if (add === '1') sheets.openForm(null);
      else if (selected) sheets.openDetail(selected.budget.id);
    } else if (budgetId) {
      showAlert(
        'Budget unavailable',
        'This budget is no longer available in the current month or privacy view.'
      );
    }
    router.setParams({ budget: undefined, add: undefined });
  }, [loaded, loadError, budgetId, add, budgets, sheets]);

  const board = useMemo(() => budgetBoard(budgets, today), [budgets, today]);
  // The budgets that need a look and that another one can cover.
  const canCover = useMemo(
    () =>
      new Set(
        board.watch
          .filter(({ progress }) => giversFor(progress, budgets, today).length > 0)
          .map(({ progress }) => progress.budget.id)
      ),
    [board, budgets, today]
  );
  const open = useMemo(() => budgetCategories(categories, hideAmounts), [categories, hideAmounts]);
  const usual = useMemo(
    () => usualSpend(spend, open, monthsBefore(periodMonth, 3)),
    [spend, open, periodMonth]
  );
  const unbudgeted = useMemo(
    () => unbudgetedSpend(spend, open, new Set(budgets.map((b) => b.budget.categoryId)), periodMonth),
    [spend, open, budgets, periodMonth]
  );
  // A month with no budgets yet starts from last month's, or else from the biggest everyday costs.
  const start = useMemo<StartItem[]>(() => {
    if (budgets.length > 0) return [];
    if (lapsed.length > 0)
      return [...lapsed]
        .sort((a, b) => b.limitAmountMinor - a.limitAmountMinor)
        .map((l) => {
          const lastMinor = monthTotals(spend, l.categoryId, monthsBefore(periodMonth, 1))[0];
          const usualMinor = usual.get(l.categoryId) ?? 0;
          return {
            categoryId: l.categoryId,
            name: l.categoryName,
            parentName: l.parentName,
            icon: l.categoryIcon,
            color: l.categoryColor,
            limitMinor: l.limitAmountMinor,
            rollover: l.rollover,
            tight:
              lastMinor > l.limitAmountMinor && usualMinor > l.limitAmountMinor
                ? { lastMinor, usualMinor }
                : undefined,
          };
        });
    return everydaySuggestions(open, usual).map((c) => ({
      categoryId: c.id,
      name: c.name,
      icon: c.icon,
      color: c.color,
      limitMinor: usual.get(c.id)!,
      rollover: false,
    }));
  }, [budgets, lapsed, open, usual, spend, periodMonth]);
  const openBudget = useCallback(
    (id: string) => {
      if (!isBusy()) sheets.openDetail(id);
    },
    [isBusy, sheets]
  );
  const openManage = useCallback(
    (progress: BudgetProgress) => {
      if (!isBusy()) sheets.openManage(progress);
    },
    [isBusy, sheets]
  );
  const openForm = useCallback(() => sheets.openForm(null), [sheets]);
  const openFormOn = useCallback((id: string) => sheets.openForm(null, id), [sheets]);
  const openCover = useCallback(
    (id: string) => {
      if (!isBusy()) sheets.openCover(id);
    },
    [isBusy, sheets]
  );

  if (!hasData && loadError)
    return <ScreenLoadError title="Budgets" message={loadError} onRetry={() => void load()} />;

  if (!loaded && !loadError) {
    return (
      <View style={styles.container}>
        <HomeWallpaper />
        <SkyHeader title="Budgets" showBack hideUser wallpaper />
        <View style={{ paddingTop: 8 }}>
          <SummarySkeleton />
          <View style={{ marginTop: 16 }}>
            <CardRowsSkeleton rows={4} meter />
          </View>
        </View>
      </View>
    );
  }

  const content = (
    <>
      {loadError && (
        <Appear style={styles.errorBanner}>
          <Text style={styles.errorTitle}>Couldn’t load your budgets</Text>
          <Text style={styles.errorDetail}>{loadError}</Text>
          <PrimaryButton title="Retry" compact variant="secondary" onPress={() => void load()} />
        </Appear>
      )}

      {budgets.length > 0 ? (
        <>
          <Hero board={board} />
          {lapsed.length > 0 && (
            <Lapsed
              items={lapsed}
              continuingId={continuingId}
              continuingAll={continuingAll}
              onContinue={onContinue}
              onContinueAll={onContinueAll}
            />
          )}
          <BudgetGrid
            board={board}
            canCover={canCover}
            onOpen={openBudget}
            onMore={openManage}
            onCover={openCover}
          />
          <QuietRows
            paid={board.paid}
            unbudgeted={unbudgeted}
            onOpen={openBudget}
            onMore={openManage}
            onAdd={openFormOn}
            addDisabled={busy}
          />
          <Pressable
            onPress={openForm}
            disabled={busy}
            style={withPressed(styles.newRow)}
            accessibilityRole="button"
            accessibilityLabel="Create a budget"
          >
            <Feather name="plus" size={16} color={theme.colors.link} />
            <Text style={styles.newText}>New budget</Text>
          </Pressable>
        </>
      ) : start.length > 0 ? (
        <BudgetsStart
          key={start.map((item) => item.categoryId).join()}
          items={start}
          periodMonth={periodMonth}
          fresh={lapsed.length > 0}
          busy={continuingAll}
          onStart={onStart}
        />
      ) : (
        <EmptyState
          scene="plan"
          title="No budgets yet"
          subtitle="Set a monthly category limit and see how much you have left as you spend."
        >
          <PrimaryButton title="Create a budget" onPress={openForm} />
        </EmptyState>
      )}
    </>
  );
  const allOver = board.leftMinor === 0 && board.overMinor > 0;
  const workspaceSheets = (
    <BudgetsSheets
      sheets={sheets}
      budgets={budgets}
      categories={categories}
      accounts={accounts}
      hideAmounts={hideAmounts}
      ready={loaded && !loadError}
      reload={load}
      onDelete={onDelete}
      onMoved={onMoved}
      spend={spend}
      usual={usual}
      canCover={canCover}
      today={today}
    />
  );
  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <SkyHeader
        collapse={collapse}
        listInset={headerHeight}
        summary={
          budgets.length > 0 ? (
            <HeaderSummary
              figure={formatMoney(allOver ? board.overMinor : board.leftMinor)}
              rest={allOver ? 'over your budgets' : 'left to spend'}
              dot={allOver ? theme.colors.expense : theme.colors.slice.saved}
            />
          ) : undefined
        }
        title="Budgets"
        showBack
        hideUser
        wallpaper
        actions={<AddButton disabled={busy} onPress={openForm} label="+ Add" />}
      />
      <SolidFade style={{ flex: 1 }}>
        <ReanimatedAnimated.ScrollView
          ref={scrollRef}
          onScroll={scrollHandler}
          refreshControl={<RefreshControl {...pull} />}
          scrollEventThrottle={16}
          contentContainerStyle={{
            paddingTop: headerHeight,
            paddingBottom: theme.layout.screenScrollPad + insets.bottom,
          }}
        >
          {content}
        </ReanimatedAnimated.ScrollView>
      </SolidFade>
      {workspaceSheets}
    </View>
  );
}
