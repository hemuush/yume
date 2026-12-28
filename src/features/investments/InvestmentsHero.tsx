import { undatedHoldings, type Portfolio } from '@/lib/portfolio';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { balanceStyles as balance } from '@/components/BalanceSummary';
import { homeInk } from '@/theme/ink';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { summaryNote } from '@/components/SummaryCard';
import { theme } from '@/constants/theme';
import { formatMaskableMoney } from '@/lib/money';
import { formatReturnPct } from '@/lib/investment';
import { roundedMinor } from '@/lib/round';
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
  trend,
}: {
  portfolio: Portfolio;
  /** The yearly rate and the days of history it comes from; null until there is enough history. */
  rate: { rate: number; days: number } | null;
  currency: string;
  /** The trend (chart and range chips), drawn inside the card. */
  trend: React.ReactNode;
}) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const money = (minor: number) => formatMaskableMoney(minor, { currency, masked: hideAmounts });
  // By the figure shown: a few paise read as ₹0, neither a gain nor a loss.
  const gain = portfolio.gainMinor == null ? null : roundedMinor(portfolio.gainMinor);
  const returnTone = hideAmounts || gain == null || gain === 0 ? undefined : gain > 0 ? 'good' : 'bad';
  const gainText =
    gain == null
      ? null
      : hideAmounts
        ? '•••• gain'
        : // "loss" already says it went down, so it takes no minus sign.
          `${gain > 0 ? '+' : ''}${money(Math.abs(gain))} ${gain < 0 ? 'loss' : 'gain'}`;
  const after = [
    portfolio.takenOutMinor > 0 ? `${money(portfolio.takenOutMinor)} taken out` : null,
    rate ? `${hideAmounts ? '••%' : formatReturnPct(rate.rate * 100).replace('+', '')} a year` : null,
  ]
    .filter(Boolean)
    .map((part) => ` · ${part}`)
    .join('');
  const missing = missingLine(portfolio, rate, hideAmounts);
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
        {!!missing && <Text style={styles.hint}>{missing}</Text>}
      </View>
    </View>
  );
});

/** What is still missing for the gain and the yearly rate; nothing when both are complete. */
function missingLine(
  portfolio: Portfolio,
  rate: { rate: number; days: number } | null,
  hideAmounts: boolean
): string {
  const unvalued = portfolio.unvaluedCount;
  if (portfolio.gainMinor == null) return 'Update a value to see the gain.';
  // Money from before Yume needs its date; otherwise the history is too short.
  const why =
    rate || hideAmounts
      ? ''
      : undatedHoldings(portfolio).length > 0
        ? 'For a yearly rate, set “Investing since” on your older investment accounts.'
        : 'A yearly rate needs three months of history.';
  const without =
    unvalued > 0 ? `${unvalued} ${unvalued === 1 ? 'holding has' : 'holdings have'} no value yet.` : '';
  return [why, without].filter(Boolean).join(' ');
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // Lines up with the chart's own inset.
    hint: { ...summaryNote, paddingHorizontal: 8, marginTop: 4 },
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
    lead: { paddingHorizontal: SCREEN.rowInset, paddingVertical: 12 },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 28,
      lineHeight: 34,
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
