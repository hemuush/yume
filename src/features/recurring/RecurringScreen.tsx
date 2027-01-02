import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import ReanimatedAnimated from 'react-native-reanimated';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { pushOnce } from '@/lib/pushOnce';
import { SolidFade } from '@/components/SolidFade';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CardRowsSkeleton } from '@/components/ListSkeleton';
import { FigureSkeleton } from '@/components/FigureSkeleton';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { SCREEN } from '@/components/screenStyles';
import { usePullRefresh } from '@/hooks/usePullRefresh';
import { theme } from '@/constants/theme';
import { AddButton } from '@/components/AddButton';
import { HeaderIconButton } from '@/components/AppHeader';
import { HeaderSummary, SkyHeader } from '@/components/SkyHeader';
import { PlanSheets } from '@/features/plan/PlanSheets';
import { PlanUpcomingTab } from '@/features/plan/PlanUpcomingTab';
import type { PlanActions } from '@/features/plan/planActions';
import { createPlanSheets } from '@/features/plan/planSheetsStore';
import { hasDateChoice, upcomingSelection } from '@/features/plan/UpcomingDates';
import { usePlanData } from '@/features/plan/usePlanData';
import { isIsoDate, toLocalIsoDate } from '@/lib/date';
import { PLAN_DAYS } from '@/features/plan/planOverview';
import { formatMoney } from '@/lib/money';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { themedStyles } from '@/theme/themedStyles';

/** Where an old link to a part of the Plan hub goes now, or undefined for the schedule itself. */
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

/** Scheduled: every dated payment ahead, then the entries further out, the paused ones and what is not set up yet. */
export default function RecurringScreen() {
  const insets = useSafeAreaInsets();
  const recurringRefreshRef = useRef<(() => Promise<void>) | null>(null);
  const [scheduleSelection, setScheduleSelection] = useState(upcomingSelection);
  const [pickerOpen, setPickerOpen] = useState(false);
  const closePicker = useCallback(() => setPickerOpen(false), []);
  // Which sheet is open is kept outside React state, so opening or closing one does not redraw the page behind it.
  const [sheets] = useState(createPlanSheets);
  const { scoped, loadError, reload } = usePlanData();
  const reloadUpcoming = useCallback(async () => {
    await Promise.all([reload(), recurringRefreshRef.current?.()]);
  }, [reload]);
  // The header sits over the page and shrinks as it scrolls.
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('scheduled');
  const pull = usePullRefresh(reloadUpcoming, headerHeight);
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
  // Leaving the page drops a payment lookup still in flight.
  useFocusEffect(useCallback(() => () => sheets.cancelPayment(), [sheets]));
  useEffect(() => () => sheets.cancelPayment(), [sheets]);

  // What the parts of the page can do, as one object that keeps its identity: they compare their props, and are drawn
  // again only for what they show.
  const actions = useMemo<PlanActions>(
    () => ({
      open: (route) => pushOnce(route),
      openDetail: sheets.openDetail,
      payEmi: (loanId) => void sheets.payEmi(loanId),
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
            />
          ) : undefined
        }
        title="Scheduled"
        showBack
        actions={
          <>
            {scoped && hasDateChoice(scoped.schedule, scoped.paidThisMonth, scheduleSelection.mode) && (
              <HeaderIconButton
                icon="calendar"
                label="Choose scheduled date"
                onPress={() => setPickerOpen(true)}
              />
            )}
            <AddButton
              label="+ Add"
              accessibilityLabel="Add a scheduled entry"
              disabled={!scoped}
              onPress={() => sheets.openDetail('new-rule', '')}
            />
          </>
        }
        wallpaper
      />
      <ReanimatedAnimated.ScrollView
        ref={scrollRef}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        style={styles.scroll}
        testID="plan-content"
        refreshControl={<RefreshControl {...pull} />}
        contentContainerStyle={{
          paddingTop: headerHeight,
          paddingBottom: theme.layout.screenScrollPad + insets.bottom,
        }}
      >
        {loadError && (
          <ScreenLoadError
            title="your schedule"
            message={loadError}
            onRetry={() => void reload()}
            embedded
            placement="section"
          />
        )}

        {!scoped ? (
          loadError ? null : (
            <View style={styles.skeletons}>
              <FigureSkeleton />
              <CardRowsSkeleton rows={3} subtitle />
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
              pickerOpen={pickerOpen}
              onPickerClose={closePicker}
            />
          </SolidFade>
        )}
      </ReanimatedAnimated.ScrollView>
      <PlanSheets sheets={sheets} data={scoped} reload={reloadUpcoming} />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    scroll: { flex: 1 },
    // Starts under the room the Money out / Money in tabs take, so the figure does not jump down.
    skeletons: { marginTop: 58, gap: SCREEN.sectionGap },
    container: { flex: 1, backgroundColor: theme.colors.home.background },
  })
);
