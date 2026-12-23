import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, View, StyleSheet, RefreshControl } from 'react-native';
import { router } from 'expo-router';
import { usePullRefresh } from '@/hooks/usePullRefresh';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ReanimatedAnimated from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { ListCard } from '@/components/SummaryCard';
import { AddButton } from '@/components/AddButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CardRowsSkeleton, SummarySkeleton } from '@/components/ListSkeleton';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { LoadFade } from '@/components/LoadFade';
import { Section } from '@/components/Section';
import { SCREEN } from '@/components/screenStyles';
import { SkyHeader } from '@/features/home/SkyHeader';
import { HomeWallpaper } from '@/features/home/HomeWallpaper';
import { ComingUp } from '@/features/investments/ComingUp';
import { HoldingPage } from '@/features/investments/HoldingPage';
import { HoldingRow } from '@/features/investments/HoldingRow';
import { HoldingsList } from '@/features/investments/HoldingsList';
import { holdingTones } from '@/features/investments/holdingTone';
import { InvestmentsHero, StartTracking } from '@/features/investments/InvestmentsHero';
import { InvestmentsSheets } from '@/features/investments/InvestmentsSheets';
import { createInvestmentsSheets } from '@/features/investments/investmentsSheetsStore';
import { NextStepCard } from '@/features/investments/NextStepCard';
import { useInvestmentsData } from '@/features/investments/useInvestmentsData';
import { WorthChart } from '@/features/investments/WorthChart';
import { theme } from '@/constants/theme';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { useStableCallback } from '@/hooks/useStableCallback';
import { toLocalIsoDate } from '@/lib/date';
import { formatMaskableMoney } from '@/lib/money';
import { investHref, withdrawHref } from '@/lib/investRoutes';
import {
  annualisedReturn,
  buildPortfolio,
  buildSeries,
  comingUp,
  monthlySipTotal,
  nextStep,
  sipsOf,
  type Holding,
  type NextStep,
  type Upcoming,
} from '@/lib/portfolio';
import { getScheme } from '@/theme/scheme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Investments as one page: the holdings as a ring round what they are worth, the one thing to do next, each holding,
 * worth over time, and what is coming up. A slice or a row opens its holding in place of the list; Back closes it.
 * Values are the ones you enter; a deposit or provident fund counts at its estimate, marked with ≈.
 */
export default function InvestmentsWorkspace() {
  const insets = useSafeAreaInsets();
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('investments');
  const { hideAmounts } = usePrivacy();
  // Which sheet is open lives outside React state: opening or closing one does not redraw the page behind it.
  const [sheets] = useState(createInvestmentsSheets);
  const { accounts, categories, rules, currency, history, loaded, hasData, loadError, reload } =
    useInvestmentsData();
  const pull = usePullRefresh(reload, headerHeight);
  const today = toLocalIsoDate(new Date());

  const portfolio = useMemo(
    () => buildPortfolio(accounts, currency, today, { estimates: true }),
    [accounts, currency, today]
  );
  const rate = useMemo(() => annualisedReturn(portfolio, history.flows, today), [portfolio, history, today]);
  const series = useMemo(() => buildSeries(portfolio, history, today), [portfolio, history, today]);
  const sips = useMemo(() => sipsOf(rules, accounts), [rules, accounts]);
  const sipMonthly = useMemo(() => monthlySipTotal(sips, accounts, currency), [sips, accounts, currency]);
  const step = useMemo(() => nextStep(portfolio, sips), [portfolio, sips]);
  const upcoming = useMemo(() => comingUp(portfolio, sips, today), [portfolio, sips, today]);
  const scheme = getScheme();
  // The tones are worked out for the colour mode, so they are made again when it changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tones = useMemo(() => holdingTones(portfolio.holdings), [portfolio, scheme]);
  const money = (minor: number, cur = currency) =>
    formatMaskableMoney(minor, { currency: cur, masked: hideAmounts });

  // The holding shown in place of the list. One that has gone (archived, deleted) simply shows the list again.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = portfolio.holdings.find((h) => h.id === pickedId) ?? null;
  const pickedSeries = useMemo(
    () => (picked ? buildSeries({ ...portfolio, holdings: [picked] }, history, today) : []),
    [picked, portfolio, history, today]
  );
  // Where the list stood when a holding opened, to come back to.
  const listAt = useRef(0);
  const { scrollY } = collapse;
  const pick = useStableCallback((id: string | null) => {
    if (id && !picked) listAt.current = scrollY.get();
    setPickedId(id);
    scrollRef.current?.scrollTo?.({ y: id ? 0 : listAt.current, animated: false });
  });
  const isPicked = picked !== null;
  useEffect(() => {
    if (!isPicked) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      pick(null);
      return true;
    });
    return () => back.remove();
  }, [isPicked, pick]);

  const open = useCallback((holding: Holding) => pick(holding.id), [pick]);
  const openOther = useCallback((holding: Holding) => sheets.openSummary(holding.account), [sheets]);
  const follow = useStableCallback((next: NextStep) => {
    if (next.kind === 'date') sheets.edit(next.holding.account);
    else if (next.kind === 'sip') sheets.editSip(next.sip.rule);
    else sheets.openUpdate();
  });
  const openUpcoming = useStableCallback((item: Upcoming) => {
    if (item.kind === 'sip') sheets.editSip(item.sip.rule);
    else if (item.holding.account.currency === currency) pick(item.holding.id);
    else sheets.openSummary(item.holding.account);
  });
  // One function for the sheets' buttons and the rows, whatever the page last drew.
  const choose = useStableCallback((mode: 'invest' | 'sip') => {
    if (portfolio.holdings.length === 1) {
      const only = portfolio.holdings[0];
      if (mode === 'invest') router.push(investHref(only.account));
      else sheets.startSip(only.account);
    } else sheets.pick(mode);
  });
  const addSip = useCallback(() => choose('sip'), [choose]);
  if (loadError && !hasData) {
    return <ScreenLoadError title="Investments" message={loadError} onRetry={() => void reload()} />;
  }

  const all = [...portfolio.holdings, ...portfolio.otherCurrency];
  const hasLocalHoldings = portfolio.holdings.length > 0;
  const none = loaded && all.length === 0;
  const pickedSip = picked ? (sips.find((sip) => sip.active && sip.holdingId === picked.id) ?? null) : null;

  const workspaceSheets = (
    <InvestmentsSheets
      sheets={sheets}
      accounts={accounts}
      categories={categories}
      holdings={portfolio.holdings}
      tones={tones}
      today={today}
      reload={reload}
    />
  );
  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <SkyHeader
        collapse={collapse}
        listInset={headerHeight}
        title="Investments"
        showBack
        onBack={picked ? () => pick(null) : undefined}
        hideUser
        wallpaper
        actions={<AddButton label="+ Add" onPress={sheets.openAdd} accessibilityLabel="Add an investment" />}
      />
      <ReanimatedAnimated.ScrollView
        ref={scrollRef}
        onScroll={scrollHandler}
        refreshControl={<RefreshControl {...pull} />}
        scrollEventThrottle={16}
        contentContainerStyle={{
          // The first card brings the top gap itself (as on Budgets, Goals and Loans), so the page adds none.
          paddingTop: headerHeight,
          paddingBottom: theme.layout.screenScrollPad + insets.bottom,
        }}
      >
        <LoadFade loaded={loaded || !!loadError}>
          {loadError && (
            <ScreenLoadError
              title="your investments"
              message={loadError}
              onRetry={() => void reload()}
              embedded
            />
          )}
          {!loaded && !loadError ? (
            // The same placeholders every other screen shows while it loads, instead of an empty screen.
            <>
              <SummarySkeleton />
              <View style={{ marginTop: 16 }}>
                <CardRowsSkeleton rows={3} subtitle />
              </View>
            </>
          ) : none ? (
            <StartTracking onAdd={sheets.openAdd} />
          ) : (
            loaded && (
              <>
                {hasLocalHoldings && (
                  <InvestmentsHero
                    portfolio={portfolio}
                    tones={tones}
                    rate={rate}
                    currency={currency}
                    picked={picked}
                    onPick={pick}
                  />
                )}
                {picked && (
                  <HoldingPage
                    holding={picked}
                    tone={tones.get(picked.id)}
                    series={pickedSeries}
                    sip={pickedSip}
                    history={history}
                    masked={hideAmounts}
                    onUpdate={() => sheets.openValue(picked.account)}
                    onInvest={() => router.push(investHref(picked.account))}
                    onWithdraw={() => router.push(withdrawHref(picked.account))}
                    onEditValue={(valuation) => sheets.openValue(picked.account, valuation)}
                    onSip={() =>
                      pickedSip ? sheets.editSip(pickedSip.rule) : sheets.startSip(picked.account)
                    }
                    onEditAccount={() => sheets.edit(picked.account)}
                    onDetails={() => sheets.openSummary(picked.account)}
                  />
                )}
                {hasLocalHoldings && !picked && (
                  <>
                    <NextStepCard
                      step={step}
                      sipAmount={
                        step.kind === 'sip'
                          ? money(
                              step.sip.rule.amountMinor,
                              accounts.find((a) => a.id === step.sip.rule.accountId)?.currency
                            )
                          : undefined
                      }
                      onPress={follow}
                    />
                    <View style={styles.mainActions}>
                      <PrimaryButton
                        title="Invest money"
                        icon="trending-up"
                        style={styles.mainAction}
                        onPress={() => choose('invest')}
                      />
                      <PrimaryButton
                        title="Update values"
                        icon="edit-3"
                        variant="secondary"
                        style={styles.mainAction}
                        onPress={sheets.openUpdate}
                      />
                    </View>
                    <HoldingsList
                      holdings={portfolio.holdings}
                      tones={tones}
                      masked={hideAmounts}
                      onOpen={open}
                    />
                    <WorthChart
                      title="Over time"
                      points={series}
                      color={theme.colors.link}
                      currency={currency}
                      masked={hideAmounts}
                    />
                  </>
                )}
                {portfolio.otherCurrency.length > 0 && !picked && (
                  <Section compact title="Other currencies">
                    <ListCard>
                      {portfolio.otherCurrency.map((holding, i) => (
                        <HoldingRow
                          key={holding.id}
                          holding={holding}
                          masked={hideAmounts}
                          onOpen={openOther}
                          divider={i > 0}
                        />
                      ))}
                    </ListCard>
                    <Text style={[styles.hint, styles.hintPad]}>
                      {hasLocalHoldings
                        ? 'Not added into the totals above.'
                        : `These holdings stay in their own currencies. Add a holding in ${currency} to invest or start a SIP here.`}
                    </Text>
                    {!hasLocalHoldings && (
                      <View style={styles.hintPad}>
                        <PrimaryButton
                          title={`Add an investment in ${currency}`}
                          compact
                          variant="secondary"
                          onPress={sheets.openAdd}
                        />
                      </View>
                    )}
                  </Section>
                )}

                {!picked && (
                  <ComingUp
                    items={upcoming}
                    accounts={accounts}
                    today={today}
                    monthly={sipMonthly > 0 ? money(sipMonthly) : undefined}
                    masked={hideAmounts}
                    onAddSip={hasLocalHoldings ? addSip : undefined}
                    onOpen={openUpcoming}
                  />
                )}
              </>
            )
          )}
        </LoadFade>
      </ReanimatedAnimated.ScrollView>

      {workspaceSheets}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    hint: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textMuted },
    hintPad: { marginHorizontal: SCREEN.gutter, marginTop: 6 },
    mainActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginHorizontal: SCREEN.gutter,
      marginTop: 10,
    },
    mainAction: { flexGrow: 1, flexBasis: 142, minWidth: 0 },
  })
);
