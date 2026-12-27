import { ScaleButton } from '@/components/ScaleButton';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { Appear } from '@/components/Appear';
import { LoadFade } from '@/components/LoadFade';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { router, useLocalSearchParams } from 'expo-router';
import { pushOnce } from '@/lib/pushOnce';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { listAccounts, listCategories, listTransactions } from '@/db/ledger';
import { getDefaultCurrency } from '@/db/settings';
import { getCategoryOverview, usualMonthly, CategoryOverview } from '@/db/reports';
import { listBudgetsForMonth, BudgetProgress } from '@/db/budgets';
import { Account, Category, Transaction } from '@/types';
import { formatMoney } from '@/lib/money';
import { toLocalIsoDate, parseLocalIsoDate, isIsoDate } from '@/lib/date';
import { ReportWindow, windowRange, windowLabel } from '@/lib/period';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { theme } from '@/constants/theme';
import { SkyHeader, HeaderSummary } from '@/components/SkyHeader';
import { ListCard } from '@/components/SummaryCard';
import { errorBannerStyles, SCREEN, flatSection } from '@/components/screenStyles';
import { HomeWallpaper } from '@/components/HomeWallpaper';
import ReanimatedAnimated from 'react-native-reanimated';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { EmptyState } from '@/components/EmptyState';
import { CardRowsSkeleton } from '@/components/ListSkeleton';
import { Section } from '@/components/Section';
import { PeriodRow } from '@/features/reports/PeriodRow';
import { TransactionRow } from '@/features/transactions/TransactionRow';
import { TransactionDetailModal } from '@/features/transactions/TransactionDetailModal';
import { longMonthYear } from '@/lib/dateLabels';
import { useReturnOrPush } from '@/hooks/useReturnOrPush';
import { timesLabel } from '@/features/reports/visits';
import { MonthBars } from '@/features/reports/MonthBars';
import { compactMoney } from '@/lib/compactMoney';
import { SplitBreakdown } from '@/features/reports/SplitBreakdown';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';
import { CategoryHero } from './CategoryHero';
import { CategoryHeroSkeleton } from '@/components/PageSkeletons';

const isThisMonth = (w: ReportWindow) => w.granularity === 'month' && w.offset === 0;

/** Subcategories shown by name; the smaller rest are grouped into one line. */
const SPLIT_SHOWN = 4;
/** Latest entries listed on the page; "See all in Activity" has the rest. */
const ENTRIES_SHOWN = 8;

const monthLong = (key: string) => longMonthYear(`${key}-01`);

/**
 * One category's whole story: period total, budget and pace, where the money went, six months of totals,
 * latest entries, links to What-if and Activity. Follows the incoming period (`g` month/year, `o` offset).
 */
export default function CategoryScreen() {
  const insets = useSafeAreaInsets();
  // The header sits over the page and shrinks as it scrolls.
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('category-detail');
  // Budgets and this page link to each other: go back to Budgets when it's
  // already open below, rather than stacking another copy.
  const returnOrPush = useReturnOrPush();
  const params = useLocalSearchParams<{ id: string; g?: string; o?: string; from?: string; to?: string }>();
  const [cursor, setCursor] = useState<ReportWindow>(() =>
    params.g === 'custom' && isIsoDate(params.from) && isIsoDate(params.to) && params.from <= params.to
      ? { granularity: 'custom', start: params.from, end: params.to }
      : {
          granularity: params.g === 'year' ? 'year' : 'month',
          offset: Math.min(0, Math.trunc(Number(params.o) || 0)),
        }
  );
  const { hideAmounts, toggleHideAmounts } = usePrivacy();
  const [category, setCategory] = useState<Category | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [overview, setOverview] = useState<CategoryOverview | null>(null);
  const [budget, setBudget] = useState<BudgetProgress | null>(null);
  const [entries, setEntries] = useState<Transaction[]>([]);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const request = useRef(0);
  // Another category or a change of privacy starts from placeholders. Another period keeps the last one on screen, under
  // its own name, until the new figures arrive: stepping through months must not blank the page each time.
  const scopeKey = `${params.id}|${hideAmounts}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [loadedCursor, setLoadedCursor] = useState<ReportWindow>(cursor);
  const loadingScope = loadedKey !== scopeKey;
  const shown = loadingScope ? cursor : loadedCursor;
  useEffect(
    () => () => {
      request.current++;
    },
    []
  );

  const load = useCallback(async () => {
    const call = ++request.current;
    const range = windowRange(cursor);
    const [cats, accs, currency] = await Promise.all([
      listCategories(true),
      listAccounts(true),
      getDefaultCurrency(),
    ]);
    const cat = cats.find((c) => c.id === params.id) ?? null;
    const isCurrentMonth = isThisMonth(cursor);
    const [ov, list, budgets] = await Promise.all([
      cat ? getCategoryOverview(cat.id, cat.kind, range) : Promise.resolve(null),
      cat
        ? listTransactions({
            currency,
            categoryId: cat.id,
            includeSubcategories: true,
            fromDate: range.start,
            toDate: range.end,
            limit: ENTRIES_SHOWN,
          })
        : Promise.resolve([]),
      cat?.kind === 'expense' && isCurrentMonth
        ? listBudgetsForMonth(undefined, hideAmounts)
        : Promise.resolve([]),
    ]);
    if (call !== request.current) return;
    setCategories(cats);
    setAccounts(accs);
    setCategory(cat);
    setOverview(ov);
    setEntries(list);
    setBudget(budgets.find((b) => b.budget.categoryId === cat?.id) ?? null);
    setLoadedKey(scopeKey);
    setLoadedCursor(cursor);
  }, [cursor, params.id, hideAmounts, scopeKey]);
  const { loaded, hasData, loadError, reload } = useScreenLoad(load);

  const range = windowRange(shown);
  const periodName = windowLabel(shown);
  const spend = category?.kind !== 'income';
  // Days the period has run so far, for the per-day figure.
  const today = toLocalIsoDate(new Date());
  const lastCountedDay = today < range.end ? today : range.end;
  const daysSoFar = Math.max(
    1,
    Math.round(
      (parseLocalIsoDate(lastCountedDay).getTime() - parseLocalIsoDate(range.start).getTime()) / 86400000
    ) + 1
  );
  const usual = overview && shown.granularity === 'month' ? usualMonthly(overview.months) : null;
  const showBudget = spend && isThisMonth(shown);
  // Against the three months before. A month still running is only called out once it has already passed the usual.
  const gap = usual != null && usual > 0 && overview ? overview.totalMinor - usual : null;
  const compared =
    gap == null || usual == null
      ? null
      : gap > 0
        ? { text: `${formatMoney(gap)} more than usual`, good: !spend }
        : isThisMonth(shown) || gap === 0
          ? { text: `Usually ${formatMoney(usual)} a month`, good: false }
          : { text: `${formatMoney(-gap)} less than usual`, good: spend };
  const split = overview?.split ?? [];
  const splitRest = split.slice(SPLIT_SHOWN);
  const splitShown = split.slice(0, splitRest.length === 1 ? SPLIT_SHOWN + 1 : SPLIT_SHOWN);
  // Activity shows one month at a time: a year or a longer custom range
  // opens its latest month (up to today), and the link says which.
  const activityMonth = (range.end < today ? range.end : today).slice(0, 7);
  const accountsById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoriesById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accountName = (id: string) => accountsById.get(id)?.name ?? '—';
  const categoryName = (id: string | null) => (id ? categoriesById.get(id)?.name : undefined) ?? '—';
  const parent = category?.parentId ? categoriesById.get(category.parentId) : undefined;
  const rootCategory = parent ?? category;
  const loanRepayments = !!rootCategory?.isSystem && rootCategory.name === 'Loan EMI';
  const singleActivityMonth =
    activityMonth === range.start.slice(0, 7) && activityMonth === range.end.slice(0, 7);
  const openActivity = () => router.navigate(`/transactions?category=${params.id}&month=${activityMonth}`);
  const openParent = () => {
    if (!parent) return;
    const period =
      cursor.granularity === 'custom'
        ? `g=custom&from=${cursor.start}&to=${cursor.end}`
        : `g=${cursor.granularity}&o=${cursor.offset}`;
    pushOnce(`/category/${parent.id}?${period}`);
  };

  if ((!hasData || loadingScope || shown !== cursor) && loadError)
    return <ScreenLoadError title="Category" message={loadError} onRetry={() => void reload()} />;

  if (loaded && !loadingScope && !category) {
    return (
      <View style={styles.container}>
        <HomeWallpaper />
        <SkyHeader title="Category" showBack wallpaper />
        <EmptyState title="This category no longer exists" />
      </View>
    );
  }

  // A savings or investment category has nothing to show while those amounts are hidden.
  const privateFamily =
    !!rootCategory &&
    categories.some((c) => c.isSensitive && (c.id === rootCategory.id || c.parentId === rootCategory.id));
  if (!loadingScope && hideAmounts && category && privateFamily) {
    return (
      <View style={styles.container}>
        <HomeWallpaper />
        <SkyHeader title={category.name} showBack wallpaper />
        <EmptyState
          title="Amounts are hidden"
          subtitle={
            category.isSensitive
              ? 'This category is marked sensitive.'
              : 'A category in this group is marked sensitive.'
          }
        >
          <PrimaryButton title="Show amounts" compact onPress={() => void toggleHideAmounts()} />
        </EmptyState>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <HomeWallpaper />
      {/* Over the page, with the period control in its band; it shrinks as the page scrolls. */}
      <SkyHeader
        title={category && category.id === params.id ? category.name : 'Category'}
        showBack
        wallpaper
        collapse={collapse}
        listInset={headerHeight}
        summary={
          !loadingScope && overview ? (
            <HeaderSummary
              figure={formatMoney(overview.totalMinor)}
              rest={category?.kind === 'income' ? 'received' : 'spent'}
              dot={category?.kind === 'income' ? theme.colors.slice.saved : theme.colors.slice.spent}
            />
          ) : undefined
        }
      >
        <PeriodRow cursor={cursor} onChange={setCursor} />
      </SkyHeader>
      <ReanimatedAnimated.ScrollView
        ref={scrollRef}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingTop: headerHeight,
          paddingBottom: Math.max(48, theme.layout.screenScrollPad) + insets.bottom,
        }}
      >
        <LoadFade loaded={!loadingScope && !!overview && !!category}>
          {loadError && (
            <Appear style={styles.errorBanner}>
              <Text style={styles.errorTitle}>Couldn’t load this category</Text>
              <Text style={styles.errorDetail}>{loadError}</Text>
              <PrimaryButton title="Retry" compact variant="secondary" onPress={() => void reload()} />
            </Appear>
          )}

          {loadingScope || !overview || !category ? (
            <>
              <CategoryHeroSkeleton />
              <View style={{ marginTop: 16 }}>
                <CardRowsSkeleton rows={3} />
              </View>
            </>
          ) : (
            <>
              <CategoryHero
                category={category}
                parent={parent}
                overview={overview}
                periodName={periodName}
                compared={compared}
                perDayMinor={
                  overview.totalMinor > 0 && !loanRepayments ? overview.totalMinor / daysSoFar : null
                }
                budget={showBudget ? budget : null}
                onOpenParent={openParent}
                onOpenBudget={() =>
                  returnOrPush(
                    { name: 'budgets' },
                    budget ? `/budgets?budget=${budget.budget.id}` : '/budgets'
                  )
                }
              />

              <Section
                title="Last 6 months"
                subtitle={usual != null && usual > 0 ? `usually ${compactMoney(usual)}` : undefined}
              >
                <ListCard style={styles.chartCard}>
                  <MonthBars months={overview.months} color={category.color} usualMinor={usual} />
                </ListCard>
              </Section>

              {split.length > 1 && (
                <Section title="Where it went">
                  <ListCard style={styles.chartCard}>
                    <SplitBreakdown
                      color={category.color}
                      totalMinor={overview.totalMinor}
                      items={[
                        ...splitShown.map((s) => ({
                          key: s.categoryId,
                          name: s.name,
                          minor: s.totalMinor,
                          count: s.count,
                          color: s.color,
                        })),
                        ...(splitRest.length > 1
                          ? [
                              {
                                key: `rest:${params.id}`,
                                name: splitRest.map((s) => s.name).join(' · '),
                                minor: splitRest.reduce((sum, s) => sum + s.totalMinor, 0),
                                visits: timesLabel(splitRest.reduce((sum, s) => sum + (s.count ?? 0), 0)),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </ListCard>
                </Section>
              )}

              {spend && loanRepayments && (
                <View style={styles.heroAction}>
                  <PrimaryButton title="View loans" variant="secondary" onPress={() => pushOnce('/loans')} />
                </View>
              )}

              {showBudget && !budget && !loanRepayments && (
                <Section title="Budget">
                  <ScaleButton
                    style={styles.noLimit}
                    onPress={() =>
                      returnOrPush({ name: 'budgets' }, `/budgets?add=1&category=${params.id}`, {
                        deliver: true,
                      })
                    }
                    accessibilityRole="button"
                  >
                    <Feather name="pie-chart" size={16} color={theme.colors.textSecondary} />
                    <Text style={styles.noLimitText}>Set a monthly limit</Text>
                    <Feather name="chevron-right" size={16} color={theme.colors.textMuted} />
                  </ScaleButton>
                </Section>
              )}

              <Section
                title="Latest entries"
                onSeeAll={singleActivityMonth ? openActivity : undefined}
                right={
                  !singleActivityMonth ? (
                    <ScaleButton
                      onPress={openActivity}
                      style={styles.activityLink}
                      accessibilityRole="button"
                      accessibilityLabel={`See ${monthLong(activityMonth)} in Activity`}
                    >
                      <Text style={styles.activityLinkText}>See {monthLong(activityMonth)} in Activity</Text>
                      <Feather name="arrow-right" size={14} color={theme.colors.link} />
                    </ScaleButton>
                  ) : undefined
                }
              >
                {entries.length === 0 ? (
                  <Text style={styles.empty}>
                    Nothing in {periodName}
                    {range.end >= today ? ' yet' : ''}.
                  </Text>
                ) : (
                  <ListCard>
                    {entries.map((tx, i) => (
                      <TransactionRow
                        key={tx.id}
                        tx={tx}
                        contextCategoryId={category.id}
                        currency={accountsById.get(tx.accountId)?.currency}
                        cat={tx.categoryId ? categoriesById.get(tx.categoryId) : undefined}
                        accountName={accountName}
                        categoryName={categoryName}
                        divider={i > 0}
                        onPress={() => setDetailTx(tx)}
                      />
                    ))}
                  </ListCard>
                )}
              </Section>
            </>
          )}
        </LoadFade>
      </ReanimatedAnimated.ScrollView>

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
        }}
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    chartCard: { paddingHorizontal: 14, paddingVertical: 10 },
    heroAction: { marginHorizontal: SCREEN.gutter, marginTop: 8 },
    noLimit: {
      ...flatSection(),
      marginHorizontal: 2,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    noLimitText: {
      flex: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textSecondary,
    },
    activityLink: { minHeight: 44, maxWidth: '55%', flexDirection: 'row', alignItems: 'center', gap: 6 },
    activityLinkText: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.link,
    },
    empty: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textMuted,
      marginHorizontal: SCREEN.gutter,
    },
    ...errorBannerStyles('compact'),
  })
);
