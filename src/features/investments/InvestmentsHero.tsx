import { FigureBlock, figureStyle } from '@/features/shared/FigureBlock';
import { FIGURE_SUB } from '@/constants/textStyles';
import { undatedHoldings, type Portfolio } from '@/lib/portfolio';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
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
 * What the Investments page leads with: what the holdings are worth and, in one line, the gain on what went in and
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
  /** The trend (chart and range chips), drawn under the figure. */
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
    <View>
      <FigureBlock
        label="Worth now"
        figure={
          hideAmounts ? (
            formatMaskableMoney(portfolio.valueMinor, { currency, masked: true })
          ) : (
            <CountUpAmount
              minor={portfolio.valueMinor}
              currency={currency}
              style={figureStyle}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
            />
          )
        }
        sub={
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
        }
      />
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
    hint: { ...summaryNote, marginTop: 8 },
    summary: { ...FIGURE_SUB, fontVariant: ['tabular-nums'] },
    gain: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    gainGood: { color: theme.colors.incomeText },
    gainBad: { color: theme.colors.expenseText },
    trend: { marginHorizontal: SCREEN.gutter, marginTop: 14 },
  })
);
