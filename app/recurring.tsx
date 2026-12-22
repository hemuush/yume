import { pullRefreshColors } from '@/components/pullRefreshColors';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import ReanimatedAnimated from 'react-native-reanimated';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SolidFade } from '@/components/SolidFade';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Appear } from '@/components/Appear';
import { CardRowsSkeleton } from '@/components/ListSkeleton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { errorBannerStyles, SCREEN } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { AddButton } from '@/components/AddButton';
import { HeaderSummary, SkyHeader } from '@/features/home/SkyHeader';
import { PlanSheets } from '@/features/plan/PlanSheets';
import { PlanUpcomingTab } from '@/features/plan/PlanUpcomingTab';
import type { PlanActions } from '@/features/plan/planActions';
import { createPlanSheets } from '@/features/plan/planSheetsStore';
import { upcomingSelection } from '@/features/plan/UpcomingDates';
import { usePlanData } from '@/features/plan/usePlanData';
import { isIsoDate, toLocalIsoDate } from '@/lib/date';
import { PLAN_DAYS } from '@/features/plan/planOverview';
import { formatMoney } from '@/lib/money';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { themedStyles } from '@/theme/themedStyles';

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
  const recurringRefreshRef = useRef<(() => Promise<void>) | null>(null);
  const [scheduleSelection, setScheduleSelection] = useState(upcomingSelection);
  // Which sheet is open is kept outside React state, so opening or closing one does not redraw the page behind it.
  const [sheets] = useState(createPlanSheets);
  const { hideAmounts, scoped, collectionsReady, loadError, reload } = usePlanData();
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
  // The header sits over the page and shrinks as it scrolls.
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('scheduled');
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
    sheets.cancelPayment();
    const date = isIsoDate(upcoming) ? upcoming : undefined;
    const today = toLocalIsoDate(new Date());
    // The agenda groups overdue payments under today.
    setScheduleSelection(upcomingSelection(date && date < today ? today : date));
    if (rule && date) sheets.openDetail('rule', rule);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    router.setParams({
      tab: undefined,
      ...(collection ? { collection: undefined } : {}),
      ...(upcoming ? { upcoming: undefined } : {}),
      ...(rule ? { rule: undefined } : {}),
    });
  }, [tabParam, collection, upcoming, rule, sheets, scrollRef]);
  // Leaving Plan drops a payment lookup still in flight.
  useFocusEffect(useCallback(() => () => sheets.cancelPayment(), [sheets]));
  useEffect(() => () => sheets.cancelPayment(), [sheets]);

  // What the parts of the page can do, as one object that keeps its identity: they compare their props, and are drawn
  // again only for what they show.
  const actions = useMemo<PlanActions>(
    () => ({
      open: (route) => router.push(route),
      openDetail: sheets.openDetail,
      payEmi: (loanId) => void sheets.payEmi(loanId),
      openRefund: sheets.openRefund,
      openComparison: sheets.openComparison,
    }),
    [sheets]
  );

  // What the whole window still asks for, beside the title once the header has shrunk.
  const dueMinor = useMemo(
    () => scoped?.schedule.days.reduce((sum, day) => sum + day.outMinor, 0) ?? 0,
    [scoped]
  );

  return (
    <View style={styles.container}>
      <SkyHeader
        collapse={collapse}
        listInset={headerHeight}
        summary={
          dueMinor > 0 ? (
            <HeaderSummary
              figure={formatMoney(dueMinor, scoped?.currency)}
              rest={`due in ${PLAN_DAYS} days`}
              dot={theme.colors.slice.spent}
            />
          ) : undefined
        }
        title="Scheduled"
        showBack
        hideUser
        actions={
          <AddButton
            label="+ Add"
            accessibilityLabel="Add recurring"
            disabled={!scoped}
            onPress={() => sheets.openDetail('new-rule', '')}
          />
        }
        wallpaper
      />
      <ReanimatedAnimated.ScrollView
        ref={scrollRef}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        style={styles.scroll}
        testID="plan-content"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            {...pullRefreshColors()}
            // Android draws the spinner at the list's top edge, which is under the header.
            progressViewOffset={headerHeight}
          />
        }
        contentContainerStyle={{
          paddingTop: headerHeight,
          paddingBottom: theme.layout.screenScrollPad + insets.bottom,
        }}
      >
        {loadError && (
          <Appear style={styles.errorBanner}>
            <Text style={styles.errorTitle}>Couldn’t load your schedule</Text>
            <Text style={styles.errorDetail}>{loadError}</Text>
            <PrimaryButton title="Retry" compact variant="secondary" onPress={() => void reload()} />
          </Appear>
        )}

        {!scoped ? (
          loadError ? null : (
            <View style={{ gap: SCREEN.sectionGap }}>
              <CardRowsSkeleton rows={3} meter />
              <CardRowsSkeleton rows={2} subtitle />
            </View>
          )
        ) : (
          <SolidFade>
            <PlanUpcomingTab
              data={scoped}
              actions={actions}
              reload={reload}
              recurringRefreshRef={recurringRefreshRef}
              selection={scheduleSelection}
              onSelectionChange={setScheduleSelection}
            />
          </SolidFade>
        )}
      </ReanimatedAnimated.ScrollView>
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
    scroll: { flex: 1 },
    container: { flex: 1, backgroundColor: theme.colors.home.background },
    ...errorBannerStyles('section'),
  })
);
