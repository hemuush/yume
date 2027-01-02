import { SplitFigure, splitFigureStyle, useBesideFacts } from '@/features/shared/SplitFigure';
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
 * What the Investments page leads with: what went in and the gain on the left, what the holdings are worth on the
 * right with the yearly rate, above the trend. With amounts hidden the figures are masked and the colours neutral.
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
  const beside = useBesideFacts(true);
  const money = (minor: number) => formatMaskableMoney(minor, { currency, masked: hideAmounts });
  // By the figure shown: a few paise read as ₹0, neither a gain nor a loss.
  const gain = portfolio.gainMinor == null ? null : roundedMinor(portfolio.gainMinor);
  const returnTone = hideAmounts || gain == null || gain === 0 ? undefined : gain > 0 ? 'good' : 'bad';
  const notes = [
    rate ? `${hideAmounts ? '••%' : formatReturnPct(rate.rate * 100).replace('+', '')} a year` : null,
    portfolio.takenOutMinor > 0 ? `${money(portfolio.takenOutMinor)} taken out` : null,
  ].filter((line) => line != null);
  const missing = missingLine(portfolio, rate, hideAmounts);
  return (
    <View>
      <SplitFigure
        side={[
          { label: 'Put in', value: money(portfolio.investedMinor) },
          ...(gain == null
            ? []
            : [
                {
                  // "Loss" already says it went down, so its figure takes no minus sign.
                  label: !hideAmounts && gain < 0 ? 'Loss' : 'Gain',
                  value: hideAmounts ? '••••' : `${gain > 0 ? '+' : ''}${money(Math.abs(gain))}`,
                  color:
                    returnTone === 'good'
                      ? theme.colors.incomeText
                      : returnTone === 'bad'
                        ? theme.colors.expenseText
                        : undefined,
                },
              ]),
        ]}
        label="Worth now"
        figure={
          hideAmounts ? (
            formatMaskableMoney(portfolio.valueMinor, { currency, masked: true })
          ) : (
            <CountUpAmount
              minor={portfolio.valueMinor}
              currency={currency}
              style={[splitFigureStyle.figure, beside]}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
            />
          )
        }
        sub={
          <>
            {notes.map((line) => (
              <Text key={line} style={[styles.summary, beside]}>
                {line}
              </Text>
            ))}
          </>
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
    trend: { marginHorizontal: SCREEN.gutter, marginTop: 8 },
  })
);
