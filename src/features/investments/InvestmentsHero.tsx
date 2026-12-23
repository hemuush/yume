import { undatedHoldings, type Portfolio } from '@/lib/portfolio';
import { EmptyState } from '@/components/EmptyState';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BalanceFact, BalanceLabel, balanceStyles as balance } from '@/components/BalanceSummary';
import { homeInk } from '@/features/home/homeInk';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { PrimaryButton } from '@/components/PrimaryButton';
import {
  SummaryCard,
  SummaryFacts,
  SummarySide,
  SummaryTop,
  summaryFigureBig,
  summaryNote,
  type FactTone,
  type SummaryFact,
} from '@/components/SummaryCard';
import { theme } from '@/constants/theme';
import { formatMaskableMoney } from '@/lib/money';
import { formatReturnPct, returnSpanLabel } from '@/lib/investment';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

/**
 * The first card of the Investments page: what the holdings are worth, the return, the gain and the yearly
 * rate as chips, and what went in. With amounts hidden the figures are masked and the colours neutral.
 */
export const InvestmentsHero = memo(function InvestmentsHero({
  portfolio,
  rate,
  currency,
  sipMonthly,
  trend,
}: {
  portfolio: Portfolio;
  /** The yearly rate and the days of history it comes from; null until there is enough history. */
  rate: { rate: number; days: number } | null;
  currency: string;
  sipMonthly: number;
  /** The standalone page's trend (chart and range chips), drawn inside the card; without it the card is the plain one. */
  trend?: React.ReactNode;
}) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const money = (minor: number) => formatMaskableMoney(minor, { currency, masked: hideAmounts });
  const gain = portfolio.gainMinor;
  const returnTone = hideAmounts || gain == null || gain === 0 ? undefined : gain > 0 ? 'good' : 'bad';
  const facts: SummaryFact[] = [
    { label: 'Put in', value: money(portfolio.investedMinor) },
    ...(portfolio.takenOutMinor > 0 ? [{ label: 'Taken out', value: money(portfolio.takenOutMinor) }] : []),
    ...(gain != null
      ? [
          {
            label: 'Gain',
            value: hideAmounts ? '••••' : `${gain < 0 ? '−' : gain > 0 ? '+' : ''}${money(Math.abs(gain))}`,
            tone: returnTone as FactTone | undefined,
          },
        ]
      : []),
    ...(sipMonthly > 0 ? [{ label: 'SIPs', value: `${money(sipMonthly)} a month` }] : []),
  ];
  const hints = (
    <>
      {rate && (
        <Text style={styles.hint}>
          {hideAmounts
            ? '••% a year'
            : `${formatReturnPct(rate.rate * 100).replace('+', '')} a year over ${returnSpanLabel(rate.days)}`}
        </Text>
      )}
      {(gain == null || (!rate && !hideAmounts) || portfolio.unvaluedCount > 0) && (
        <Text style={styles.hint}>
          {gain == null ? 'Update a value to see the gain.' : !rate ? withoutRate(portfolio) : ''}
          {portfolio.unvaluedCount > 0 && gain != null
            ? ` ${portfolio.unvaluedCount} ${portfolio.unvaluedCount === 1 ? 'holding has' : 'holdings have'} no value yet.`
            : ''}
        </Text>
      )}
    </>
  );
  if (trend !== undefined) {
    const gainText =
      gain == null
        ? '—'
        : hideAmounts
          ? '••••'
          : `${gain < 0 ? '−' : gain > 0 ? '+' : ''}${money(Math.abs(gain))}`;
    const gainColor =
      returnTone === 'good'
        ? theme.colors.incomeText
        : returnTone === 'bad'
          ? theme.colors.expenseText
          : homeInk.text;
    return (
      <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={balance.card}>
        <View style={[balance.lead, stacked && balance.leadStacked]}>
          <View style={balance.leadText}>
            <BalanceLabel icon="chart-line">Worth now</BalanceLabel>
            {hideAmounts ? (
              <Text style={balance.figure}>
                {formatMaskableMoney(portfolio.valueMinor, { currency, masked: true })}
              </Text>
            ) : (
              <CountUpAmount
                minor={portfolio.valueMinor}
                currency={currency}
                style={balance.figure}
                numberOfLines={stacked ? undefined : 1}
                adjustsFontSizeToFit={!stacked}
              />
            )}
          </View>
          {portfolio.returnPct != null && (
            <View
              style={[styles.pill, !returnTone && styles.pillNeutral, returnTone === 'bad' && styles.pillBad]}
            >
              <Text
                style={[
                  styles.pillText,
                  !returnTone && styles.textNeutral,
                  returnTone === 'bad' && styles.pillTextBad,
                ]}
              >
                {hideAmounts ? '••% return' : `${formatReturnPct(portfolio.returnPct)} return`}
              </Text>
            </View>
          )}
        </View>
        {trend}
        <View style={[balance.facts, styles.gainFacts, stacked && balance.factsStacked]}>
          <BalanceFact label="Put in" value={money(portfolio.investedMinor)} />
          <BalanceFact label="Gain" value={gainText} color={gainColor} divider={!stacked} />
          <BalanceFact
            label="Annual return"
            value={rate ? (hideAmounts ? '••%' : formatReturnPct(rate.rate * 100).replace('+', '')) : '—'}
            divider={!stacked}
          />
        </View>
        {(gain == null || portfolio.unvaluedCount > 0 || (!rate && !hideAmounts)) && (
          <View style={styles.hints}>
            {hintsWithoutRate(gain, rate, hideAmounts, portfolio.unvaluedCount, withoutRate(portfolio))}
          </View>
        )}
      </LinearGradient>
    );
  }
  return (
    <SummaryCard wash>
      <SummaryTop
        icon="chart-line"
        label="Worth now"
        figure={
          hideAmounts ? (
            <Text style={summaryFigureBig}>
              {formatMaskableMoney(portfolio.valueMinor, { currency, masked: true })}
            </Text>
          ) : (
            <CountUpAmount
              minor={portfolio.valueMinor}
              currency={currency}
              style={summaryFigureBig}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
            />
          )
        }
        side={
          portfolio.returnPct != null ? (
            <SummarySide
              main={hideAmounts ? '••% return' : `${formatReturnPct(portfolio.returnPct)} return`}
              tone={returnTone}
            />
          ) : undefined
        }
      />
      <SummaryFacts facts={facts} />
      {hints}
    </SummaryCard>
  );
});

/** Why there is no yearly rate yet: money from before Yume needs its date, else the history is too short. */
function withoutRate(portfolio: Portfolio) {
  return undatedHoldings(portfolio).length > 0
    ? 'For a yearly rate, set “Investing since” on your older investment accounts.'
    : 'A yearly rate needs three months of history.';
}

/** What is still missing for the gain and the yearly rate, in the washed card's own small print. */
function hintsWithoutRate(
  gain: number | null,
  rate: { rate: number; days: number } | null,
  hideAmounts: boolean,
  unvalued: number,
  why: string
) {
  const first = gain == null ? 'Update a value to see the gain.' : !rate && !hideAmounts ? why : '';
  const second =
    unvalued > 0 && gain != null
      ? `${unvalued} ${unvalued === 1 ? 'holding has' : 'holdings have'} no value yet.`
      : '';
  return <Text style={styles.hint}>{[first, second].filter(Boolean).join(' ')}</Text>;
}

/** What a first-time visitor sees: three steps and one button. */
export function StartTracking({ onAdd }: { onAdd: () => void }) {
  return (
    <SummaryCard wash>
      <EmptyState
        scene="chart"
        title="Start tracking in 3 steps"
        subtitle="Add a holding, record what you invested, then update its value to see your gain or loss."
      >
        <PrimaryButton title="Add your first investment" onPress={onAdd} />
      </EmptyState>
    </SummaryCard>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hint: { ...summaryNote },
    pill: {
      marginTop: 2,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 14,
      backgroundColor: theme.colors.incomeTint,
    },
    pillNeutral: { backgroundColor: theme.colors.home.control },
    textNeutral: { color: homeInk.secondary },
    pillBad: { backgroundColor: theme.colors.expenseTint },
    pillText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: homeInk.positive },
    pillTextBad: { color: homeInk.negative },
    gainFacts: { marginTop: 2 },
    hints: { marginTop: 6 },
  })
);
