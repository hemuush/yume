import { undatedHoldings, type Portfolio } from '@/lib/portfolio';
import { EmptyState } from '@/components/EmptyState';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { balanceStyles as balance } from '@/components/BalanceSummary';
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
import { SCREEN } from '@/components/screenStyles';

/**
 * The first card of the Investments page: what the holdings are worth and, in one line, the gain on what went in and
 * the yearly rate, above the trend. With amounts hidden the figures are masked and the colours neutral.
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
        ? null
        : hideAmounts
          ? '•••• gain'
          : `${gain < 0 ? '−' : gain > 0 ? '+' : ''}${money(Math.abs(gain))} ${gain < 0 ? 'loss' : 'gain'}`;
    const after = [
      portfolio.takenOutMinor > 0 ? `${money(portfolio.takenOutMinor)} taken out` : null,
      rate ? `${hideAmounts ? '••%' : formatReturnPct(rate.rate * 100).replace('+', '')} a year` : null,
    ]
      .filter(Boolean)
      .map((part) => ` · ${part}`)
      .join('');
    const incomplete = gain == null || portfolio.unvaluedCount > 0 || (!rate && !hideAmounts);
    return (
      <View style={styles.card}>
        <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={styles.lead}>
          <Text style={balance.label}>Worth now</Text>
          {hideAmounts ? (
            <Text style={styles.figure}>
              {formatMaskableMoney(portfolio.valueMinor, { currency, masked: true })}
            </Text>
          ) : (
            <CountUpAmount
              minor={portfolio.valueMinor}
              currency={currency}
              style={styles.figure}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
            />
          )}
          <Text style={styles.summary}>
            {gainText && (
              <Text
                style={[
                  styles.gain,
                  returnTone === 'good' && styles.gainGood,
                  returnTone === 'bad' && styles.gainBad,
                ]}
              >
                {gainText}
              </Text>
            )}
            {`${gainText ? ' on ' : ''}${money(portfolio.investedMinor)} put in${after}`}
          </Text>
        </LinearGradient>
        <View style={styles.trend}>
          {trend}
          {incomplete &&
            hintsWithoutRate(gain, rate, hideAmounts, portfolio.unvaluedCount, withoutRate(portfolio))}
        </View>
      </View>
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
    card: {
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
      overflow: 'hidden',
      ...theme.shadow.card,
    },
    lead: { paddingHorizontal: 16, paddingVertical: 12 },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 30,
      lineHeight: 36,
      letterSpacing: -0.8,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    summary: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    gain: { fontFamily: theme.font.bodyBold, color: homeInk.text },
    gainGood: { color: theme.colors.incomeText },
    gainBad: { color: theme.colors.expenseText },
    trend: { paddingHorizontal: 8, paddingTop: 6, paddingBottom: 8 },
  })
);
