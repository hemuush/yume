import { useMemo, useState } from 'react';
import { View, StyleSheet, RefreshControl } from 'react-native';
import { pushOnce } from '@/lib/pushOnce';
import { usePullRefresh } from '@/hooks/usePullRefresh';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ReanimatedAnimated from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { ListCard } from '@/components/SummaryCard';
import { AddButton } from '@/components/AddButton';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SettingsRow } from '@/components/SettingsRow';
import { CardRowsSkeleton } from '@/components/ListSkeleton';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { LoadFade } from '@/components/LoadFade';
import { Section } from '@/components/Section';
import { SCREEN } from '@/components/screenStyles';
import { SkyHeader } from '@/components/SkyHeader';
import { HomeWallpaper } from '@/components/HomeWallpaper';
import { HoldingRow } from '@/features/investments/HoldingRow';
import { InvestmentsHero } from '@/features/investments/InvestmentsHero';
import { PortfolioCard } from '@/features/investments/PortfolioCard';
import { InvestmentsSheets } from '@/features/investments/InvestmentsSheets';
import { createInvestmentsSheets } from '@/features/investments/investmentsSheetsStore';
import { SipRow } from '@/features/investments/SipRow';
import { useInvestmentsData } from '@/features/investments/useInvestmentsData';
import { theme } from '@/constants/theme';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { useStableCallback } from '@/hooks/useStableCallback';
import { toLocalIsoDate } from '@/lib/date';
import { formatMaskableMoney } from '@/lib/money';
import { investHref } from '@/lib/investRoutes';
import { annualisedReturn, buildPortfolio, buildSeries, monthlySipTotal, sipsOf } from '@/lib/portfolio';
import { themedStyles } from '@/theme/themedStyles';
import { InvestmentsHeroSkeleton } from '@/components/PageSkeletons';

/**
 * Investments as one page: what they are worth, the gain and the yearly rate, the trend, where the money sits,
 * each holding, and the SIPs going in. Reached from Plan and from Profile. Values are the ones you enter, so
 * each holding shows how old its value is.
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

  const portfolio = useMemo(() => buildPortfolio(accounts, currency, today), [accounts, currency, today]);
  const rate = useMemo(() => annualisedReturn(portfolio, history.flows, today), [portfolio, history, today]);
  const series = useMemo(() => buildSeries(portfolio, history, today), [portfolio, history, today]);
  // Each holding’s part of the total, for its row. None with one holding, or with amounts hidden (it would give them away).
  const shares = useMemo(() => {
    const out = new Map<string, { fraction: number; color: string }>();
    const { holdings, valueMinor } = portfolio;
    if (hideAmounts || holdings.length < 2 || valueMinor <= 0) return out;
    const palette = theme.colors.splitPalette;
    holdings.forEach((holding, i) =>
      out.set(holding.id, {
        fraction: Math.max(0, holding.valueMinor) / valueMinor,
        color: palette[i % palette.length],
      })
    );
    return out;
  }, [portfolio, hideAmounts]);
  const sips = useMemo(() => sipsOf(rules, accounts), [rules, accounts]);
  const sipMonthly = useMemo(() => monthlySipTotal(sips, accounts, currency), [sips, accounts, currency]);
  // One element for the hero's trend (the hero compares its props by identity), so switching the range draws only the chart.
  const trend = useMemo(
    () => <PortfolioCard series={series} today={today} currency={currency} masked={hideAmounts} />,
    [series, today, currency, hideAmounts]
  );
  const money = (minor: number, cur = currency) =>
    formatMaskableMoney(minor, { currency: cur, masked: hideAmounts });

  // One function for the sheets' buttons and the rows, whatever the page last drew.
  const choose = useStableCallback((mode: 'invest' | 'sip') => {
    if (portfolio.holdings.length === 1) {
      const only = portfolio.holdings[0];
      if (mode === 'invest') pushOnce(investHref(only.account));
      else sheets.startSip(only.account);
    } else sheets.pick(mode);
  });
  if (loadError && !hasData) {
    return <ScreenLoadError title="Investments" message={loadError} onRetry={() => void reload()} />;
  }

  const all = [...portfolio.holdings, ...portfolio.otherCurrency];
  const hasLocalHoldings = portfolio.holdings.length > 0;
  const none = loaded && all.length === 0;
  const sipAmount = (sip: (typeof sips)[number]) =>
    money(sip.rule.amountMinor, accounts.find((account) => account.id === sip.rule.accountId)?.currency);

  const workspaceSheets = (
    <InvestmentsSheets
      sheets={sheets}
      accounts={accounts}
      categories={categories}
      holdings={portfolio.holdings}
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
              placement="section"
            />
          )}
          {!loaded && !loadError ? (
            // The same placeholders every other screen shows while it loads, instead of an empty screen.
            <>
              <InvestmentsHeroSkeleton />
              <View style={styles.skeletonRows}>
                <CardRowsSkeleton rows={3} subtitle />
              </View>
            </>
          ) : none ? (
            <EmptyState
              scene="chart"
              title="No investments yet"
              subtitle="Add one, then update its value now and then to see the gain."
            >
              <PrimaryButton title="Add an investment" onPress={sheets.openAdd} />
            </EmptyState>
          ) : (
            loaded && (
              <>
                {hasLocalHoldings && (
                  <>
                    <InvestmentsHero portfolio={portfolio} rate={rate} currency={currency} trend={trend} />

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

                    <Section compact title={`Holdings · ${portfolio.holdings.length}`}>
                      <ListCard>
                        {portfolio.holdings.map((holding, i) => (
                          <HoldingRow
                            key={holding.id}
                            holding={holding}
                            today={today}
                            masked={hideAmounts}
                            onOpen={sheets.openSummary}
                            divider={i > 0}
                            share={shares.get(holding.id)}
                          />
                        ))}
                      </ListCard>
                    </Section>
                  </>
                )}
                {portfolio.otherCurrency.length > 0 && (
                  <Section compact title="Other currencies">
                    <ListCard>
                      {portfolio.otherCurrency.map((holding, i) => (
                        <HoldingRow
                          key={holding.id}
                          holding={holding}
                          today={today}
                          masked={hideAmounts}
                          onOpen={sheets.openSummary}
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

                {(hasLocalHoldings || sips.length > 0) && (
                  <Section compact title={sipMonthly > 0 ? `SIPs · ${money(sipMonthly)} a month` : 'SIPs'}>
                    <ListCard>
                      {sips.map((sip, i) => (
                        <SipRow
                          key={sip.rule.id}
                          sip={sip}
                          value={sipAmount(sip)}
                          divider={i > 0}
                          onOpen={sheets.editSip}
                        />
                      ))}
                      {hasLocalHoldings && (
                        <SettingsRow
                          icon="plus"
                          round
                          label="Add a SIP"
                          sub={sips.length === 0 ? 'The same amount every month' : undefined}
                          onPress={() => choose('sip')}
                          divider={sips.length > 0}
                        />
                      )}
                    </ListCard>
                  </Section>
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
    skeletonRows: { marginTop: SCREEN.sectionGap },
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
