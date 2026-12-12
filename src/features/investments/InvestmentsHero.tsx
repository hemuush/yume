import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SCREEN } from '@/components/screenStyles';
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
import type { Portfolio } from '@/lib/portfolio';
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
          {gain == null
            ? 'Update a value to see the gain.'
            : !rate
              ? 'A yearly rate needs three months of history.'
              : ''}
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
      <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={styles.washed}>
        <View style={[styles.lead, stacked && styles.leadStacked]}>
          <View style={styles.leadText}>
            <Text style={styles.washedLabel}>Worth now</Text>
            {hideAmounts ? (
              <Text style={styles.washedFigure}>
                {formatMaskableMoney(portfolio.valueMinor, { currency, masked: true })}
              </Text>
            ) : (
              <CountUpAmount
                minor={portfolio.valueMinor}
                currency={currency}
                style={styles.washedFigure}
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
        <View style={[styles.facts, stacked && styles.factsStacked]}>
          <WashedFact label="Put in" value={money(portfolio.investedMinor)} />
          <WashedFact label="Gain" value={gainText} color={gainColor} divider={!stacked} />
          <WashedFact
            label="Annual return"
            value={rate ? (hideAmounts ? '••%' : formatReturnPct(rate.rate * 100).replace('+', '')) : '—'}
            divider={!stacked}
          />
        </View>
        {(gain == null || portfolio.unvaluedCount > 0 || (!rate && !hideAmounts)) && (
          <View style={styles.hints}>
            {hintsWithoutRate(gain, rate, hideAmounts, portfolio.unvaluedCount)}
          </View>
        )}
      </LinearGradient>
    );
  }
  return (
    <SummaryCard wash>
      <SummaryTop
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

function WashedFact({
  label,
  value,
  color,
  divider,
}: {
  label: string;
  value: string;
  color?: string;
  divider?: boolean;
}) {
  const stacked = useStacked();
  return (
    <View style={[styles.fact, stacked && styles.factStacked, divider && styles.factDivider]}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text
        style={[styles.factValue, color ? { color } : null]}
        numberOfLines={stacked ? undefined : 1}
        adjustsFontSizeToFit={!stacked}
      >
        {value}
      </Text>
    </View>
  );
}

/** What is still missing for the gain and the yearly rate, in the washed card's own small print. */
function hintsWithoutRate(
  gain: number | null,
  rate: { rate: number; days: number } | null,
  hideAmounts: boolean,
  unvalued: number
) {
  const first =
    gain == null
      ? 'Update a value to see the gain.'
      : !rate && !hideAmounts
        ? 'A yearly rate needs three months of history.'
        : '';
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
      <Text style={styles.title}>Start tracking in 3 steps</Text>
      {[
        'Add an investment: a fund, stocks, gold or a deposit.',
        'Invest money into it from a bank account.',
        'Update its value now and then to see the gain.',
      ].map((line, i) => (
        <Text key={line} style={styles.hint}>
          <Text style={styles.stepNo}>{i + 1}. </Text>
          {line}
        </Text>
      ))}
      <PrimaryButton title="Add your first investment" onPress={onAdd} />
    </SummaryCard>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    title: { fontFamily: theme.font.roundedBold, fontSize: 15, color: theme.colors.textPrimary },
    hint: { ...summaryNote },
    washed: {
      marginHorizontal: SCREEN.gutter,
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 10,
      borderRadius: 24,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    lead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
    leadStacked: { flexDirection: 'column', gap: 4 },
    leadText: { flexShrink: 1, minWidth: 0 },
    washedLabel: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    washedFigure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 32,
      lineHeight: 38,
      letterSpacing: -1,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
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
    pillText: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: homeInk.positive },
    pillTextBad: { color: homeInk.negative },
    facts: {
      flexDirection: 'row',
      marginTop: 2,
      paddingTop: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: homeInk.divider,
    },
    factsStacked: { flexDirection: 'column', gap: 8 },
    fact: { flex: 1, minWidth: 0, alignItems: 'center' },
    factStacked: { flex: 0, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
    factDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: homeInk.divider },
    factLabel: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    factValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    hints: { marginTop: 6 },
    stepNo: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
  })
);
