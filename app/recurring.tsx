import { pullRefreshColors } from '@/components/pullRefreshColors';
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SolidFade } from '@/components/SolidFade';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Appear } from '@/components/Appear';
import { CardRowsSkeleton } from '@/components/ListSkeleton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SCREEN } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { SkyHeader } from '@/features/home/SkyHeader';
import { PlanDebtTab } from '@/features/plan/PlanDebtTab';
import { PLAN_TABS as TABS, PlanNavigation, type PlanTab } from '@/features/plan/PlanNavigation';
import { PlanMoneyTab, type MoneySection } from '@/features/plan/PlanMoneyTab';
import { PlanOverviewTab } from '@/features/plan/PlanOverviewTab';
import { PlanSheets } from '@/features/plan/PlanSheets';
import { PlanUpcomingTab } from '@/features/plan/PlanUpcomingTab';
import type { PlanActions } from '@/features/plan/planActions';
import { createPlanSheets } from '@/features/plan/planSheetsStore';
import { upcomingSelection } from '@/features/plan/UpcomingDates';
import { usePlanData } from '@/features/plan/usePlanData';
import { isIsoDate, toLocalIsoDate } from '@/lib/date';
import { withPressedTint } from '@/lib/pressed';
import { useTabScrollPad } from '@/lib/uiScale';
import { useTabScrollToTop } from '@/hooks/useTabScrollToTop';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';
import { useKeptAcrossModeChange } from '@/theme/useKeptAcrossModeChange';

/** The standalone screen that took over a part of the old Plan hub, or undefined for what Plan still shows. */
function ownScreenOf(tab: string | undefined, section: string | undefined) {
  if (tab === 'debt') return '/loans' as const;
  if (tab === 'goals') return '/savings-goals' as const;
  if (tab === 'budgets') return '/budgets' as const;
  if (tab !== 'money') return undefined;
  return section === 'goals'
    ? ('/savings-goals' as const)
    : section === 'investments'
      ? ('/investments' as const)
      : ('/budgets' as const);
}

export default function PlanScreen() {
  const insets = useSafeAreaInsets();
  const tabScrollPad = useTabScrollPad();
  const { accent } = useAccent();
  const [tab, setTab] = useKeptAcrossModeChange<PlanTab>('plan-tab', 'overview');
  const recurringRefreshRef = useRef<(() => Promise<void>) | null>(null);
  const [scheduleSelection, setScheduleSelection] = useState(upcomingSelection);
  const [moneyFocus, setMoneyFocus] = useState<MoneySection>();
  const [moneyBodyLayout, setMoneyBodyLayout] = useState<{ error: string | null; y: number }>();
  // Which sheet is open is kept outside React state, so opening or closing one does not redraw the page behind it.
  const [sheets] = useState(createPlanSheets);
  const { hideAmounts, scoped, collectionsReady, version, loadError, reload } = usePlanData();
  const [refreshing, setRefreshing] = useState(false);
  const reloadUpcoming = useCallback(async () => {
    await Promise.all([reload(), recurringRefreshRef.current?.()]);
  }, [reload]);
  const refresh = useSaveOnce(async () => {
    setRefreshing(true);
    try {
      await reloadUpcoming();
    } finally {
      setRefreshing(false);
    }
  });
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // Home's "See all upcoming" arrives with ?tab=upcoming; the param is spent once it has picked the tab.
  const {
    tab: tabParam,
    collection,
    upcoming,
    rule,
  } = useLocalSearchParams<{ tab?: string; collection?: string; upcoming?: string; rule?: string }>();
  useEffect(() => {
    if (tabParam == null) return;
    // Budgets, goals, investments and loans are their own screens now; an old link to one goes there.
    const own = ownScreenOf(tabParam, collection);
    if (own) {
      router.setParams({ tab: undefined, ...(collection ? { collection: undefined } : {}) });
      router.push(own);
      return;
    }
    const requested = tabParam;
    const picked = TABS.find((t) => t.value === requested);
    if (picked) {
      sheets.cancelPayment();
      if (picked.value === 'upcoming') {
        const date = isIsoDate(upcoming) ? upcoming : undefined;
        const today = toLocalIsoDate(new Date());
        // The agenda groups overdue payments under today.
        setScheduleSelection(upcomingSelection(date && date < today ? today : date));
        if (rule && date) sheets.openDetail('rule', rule);
      }
      setMoneyFocus(
        picked.value === 'money' &&
          (collection === 'budgets' || collection === 'goals' || collection === 'investments')
          ? collection
          : undefined
      );
      setTab(picked.value);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
    router.setParams({
      tab: undefined,
      ...(collection ? { collection: undefined } : {}),
      ...(upcoming ? { upcoming: undefined } : {}),
      ...(rule ? { rule: undefined } : {}),
    });
  }, [tabParam, collection, upcoming, rule, setTab, sheets]);
  // Leaving Plan drops a payment lookup still in flight.
  useFocusEffect(useCallback(() => () => sheets.cancelPayment(), [sheets]));
  useEffect(() => () => sheets.cancelPayment(), [sheets]);

  useTabScrollToTop(scrollRef);
  const selectTab = useCallback(
    (next: PlanTab, date?: string, section?: MoneySection) => {
      const own = ownScreenOf(next, section);
      if (own) {
        router.push(own);
        return;
      }
      sheets.cancelPayment();
      setMoneyFocus(next === 'money' ? section : undefined);
      if (next === 'upcoming' && date) {
        setScheduleSelection(upcomingSelection(date));
      }
      setTab(next);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    },
    [setTab, sheets]
  );
  const focusMoneySection = useCallback(
    (section: MoneySection, y: number) => {
      if (section !== moneyFocus || !moneyBodyLayout || moneyBodyLayout.error !== loadError) return;
      scrollRef.current?.scrollTo({ y: moneyBodyLayout.y + y, animated: false });
      setMoneyFocus(undefined);
    },
    [moneyFocus, moneyBodyLayout, loadError]
  );
  // What the parts of the page can do, as one object that keeps its identity: they compare their props, and are drawn
  // again only for what they show.
  const actions = useMemo<PlanActions>(
    () => ({
      open: (route) => router.push(route),
      openDetail: sheets.openDetail,
      selectTab,
      payEmi: (loanId) => void sheets.payEmi(loanId),
      openRefund: sheets.openRefund,
      openComparison: sheets.openComparison,
    }),
    [sheets, selectTab]
  );
  // The pending refunds and the plan check read their own data again after each load of the page.
  const refreshToken = useMemo(() => ({ version }), [version]);

  return (
    <View style={styles.container}>
      <SkyHeader
        title="Bills"
        showBack
        hideUser
        actions={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add to your plan"
            disabled={!scoped}
            accessibilityState={{ disabled: !scoped }}
            onPress={sheets.openMenu}
            style={withPressedTint(accent, styles.addPlan)}
          >
            <Feather name="plus" size={16} color={theme.colors.textPrimary} />
            <Text style={styles.headLinkText}>Add</Text>
          </Pressable>
        }
        expandedTitleSize={26}
        wallpaper
      />
      <View style={styles.tabs}>
        <PlanNavigation value={tab} onChange={selectTab} />
      </View>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        testID="plan-content"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} {...pullRefreshColors()} />
        }
        contentContainerStyle={{
          paddingTop: tab === 'upcoming' ? 0 : theme.layout.screenTopGap,
          paddingBottom: tabScrollPad + insets.bottom,
        }}
      >
        {loadError && (
          <Appear style={styles.errorBanner}>
            <Text style={styles.errorTitle}>
              {scoped && !collectionsReady
                ? 'Couldn’t load budgets, goals and people'
                : 'Couldn’t load your plans'}
            </Text>
            <Text style={styles.errorDetail}>{loadError}</Text>
            {!scoped && (
              <Text style={styles.errorDetail}>The forecast may be incomplete until this is resolved.</Text>
            )}
            <PrimaryButton title="Try again" onPress={() => void reload()} />
          </Appear>
        )}

        {!scoped || (tab === 'money' && !collectionsReady) ? (
          loadError ? null : (
            <View style={{ gap: SCREEN.sectionGap }}>
              <CardRowsSkeleton rows={3} meter />
              <CardRowsSkeleton rows={2} subtitle />
            </View>
          )
        ) : (
          <SolidFade
            key={tab}
            onLayout={
              tab === 'money'
                ? ({ nativeEvent }) => {
                    const { y } = nativeEvent.layout;
                    setMoneyBodyLayout((previous) =>
                      previous?.error === loadError && previous.y === y ? previous : { error: loadError, y }
                    );
                  }
                : undefined
            }
          >
            {tab === 'overview' && (
              <PlanOverviewTab
                data={scoped}
                collectionsReady={collectionsReady}
                hideAmounts={hideAmounts}
                refreshToken={refreshToken}
                actions={actions}
              />
            )}
            {tab === 'upcoming' && (
              <PlanUpcomingTab
                data={scoped}
                actions={actions}
                reload={reload}
                recurringRefreshRef={recurringRefreshRef}
                selection={scheduleSelection}
                onSelectionChange={setScheduleSelection}
              />
            )}
            {tab === 'money' && (
              <PlanMoneyTab
                data={scoped}
                refreshToken={refreshToken}
                hideAmounts={hideAmounts}
                actions={actions}
                focusSection={moneyFocus}
                onSectionLayout={focusMoneySection}
                reload={reload}
              />
            )}
            {tab === 'debt' && (
              <PlanDebtTab data={scoped} actions={actions} refreshToken={refreshToken} reload={reload} />
            )}
          </SolidFade>
        )}
      </ScrollView>
      <PlanSheets
        sheets={sheets}
        data={scoped}
        collectionsReady={collectionsReady}
        hideAmounts={hideAmounts}
        reload={reloadUpcoming}
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    addPlan: {
      minHeight: 44,
      paddingHorizontal: 12,
      borderRadius: 22,
      backgroundColor: theme.colors.home.control,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    tabs: { marginHorizontal: SCREEN.gutter, marginBottom: 4 },
    scroll: { flex: 1 },
    headLinkText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    container: { flex: 1, backgroundColor: theme.colors.home.background },
    errorBanner: {
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
      marginBottom: 12,
      padding: 14,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.expenseTint,
      borderWidth: theme.border.thin,
      borderColor: theme.colors.expense,
    },
    errorTitle: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.expenseText },
    errorDetail: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 3,
      lineHeight: 16,
    },
  })
);
