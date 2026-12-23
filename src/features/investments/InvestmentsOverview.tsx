import { memo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Overview, type OverviewTone } from '@/components/Overview';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { homeInk } from '@/features/home/homeInk';
import { addMonthsToIsoDate } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import { formatReturnPct } from '@/lib/investment';
import { formatMaskableMoney } from '@/lib/money';
import type { Portfolio, SeriesPoint } from '@/lib/portfolio';
import { themedStyles } from '@/theme/themedStyles';
import { WorthChart } from './WorthChart';

const RANGES = [
  { label: '1M', months: 1 },
  { label: '6M', months: 6 },
  { label: '1Y', months: 12 },
  { label: 'All', months: 0 },
] as const;

/**
 * The first card of the Investments list: what the holdings are worth and their return, that worth over the range
 * picked, then what was put in, what it earned and the SIPs a month. `footer` is the one thing that needs doing.
 */
export const InvestmentsOverview = memo(function InvestmentsOverview({
  portfolio,
  rate,
  series,
  sipMonthlyMinor,
  currency,
  today,
  masked,
  footer,
}: {
  portfolio: Portfolio;
  rate: { rate: number; days: number } | null;
  series: SeriesPoint[];
  sipMonthlyMinor: number;
  currency: string;
  today: string;
  masked: boolean;
  footer?: React.ReactNode;
}) {
  const [months, setMonths] = useState(0);
  const money = (minor: number) => formatMaskableMoney(minor, { currency, masked });
  const gain = portfolio.gainMinor;
  const sign = masked || !gain ? '' : gain > 0 ? '+' : '−';
  const tone: OverviewTone = masked || !gain ? 'plain' : gain > 0 ? 'good' : 'bad';
  const pct = rate ? rate.rate * 100 : portfolio.returnPct;
  const from = months ? addMonthsToIsoDate(today, -months) : '';
  const shown = from ? series.filter((point) => point.date >= from) : series;
  return (
    <Overview
      label="Worth now"
      minor={portfolio.valueMinor}
      currency={currency}
      text={
        masked || portfolio.estimated
          ? `${portfolio.estimated && !masked ? '≈' : ''}${money(portfolio.valueMinor)}`
          : undefined
      }
      pill={pct == null || masked ? null : `${formatReturnPct(pct)} ${rate ? 'a year' : 'so far'}`}
      pillTone={pct != null && pct < 0 ? 'bad' : 'good'}
      facts={[
        { label: 'Put in', value: money(portfolio.investedMinor) },
        ...(gain != null
          ? [
              {
                label: gain < 0 && !masked ? 'Lost' : 'Earned',
                value: `${sign}${money(Math.abs(gain))}`,
                tone,
              },
            ]
          : []),
        ...(portfolio.takenOutMinor > 0
          ? [{ label: 'Taken out', value: money(portfolio.takenOutMinor) }]
          : []),
        ...(sipMonthlyMinor > 0 && portfolio.takenOutMinor <= 0
          ? [{ label: 'SIP a month', value: money(sipMonthlyMinor) }]
          : []),
      ]}
      // The line runs edge to edge, as it did under the ring.
      footer={footer ? <View style={styles.footer}>{footer}</View> : null}
    >
      {series.length > 1 && (
        <>
          {shown.length > 1 ? (
            <WorthChart points={shown} color={homeInk.tick} currency={currency} masked={masked} bare />
          ) : (
            <Text style={styles.empty}>Not enough values in this range yet.</Text>
          )}
          <View style={styles.ranges} accessibilityRole="tablist">
            {RANGES.map((range) => {
              const on = range.months === months;
              return (
                <Pressable
                  key={range.label}
                  onPress={() => {
                    haptics.tap();
                    setMonths(range.months);
                  }}
                  hitSlop={{ top: 10, bottom: 10 }}
                  style={[styles.range, on && styles.rangeOn]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`Chart range ${range.label}`}
                >
                  <Text style={[styles.rangeText, on && styles.rangeTextOn]}>{range.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </Overview>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    footer: { marginTop: 8, marginHorizontal: -14, marginBottom: -12 },
    empty: {
      marginTop: 10,
      fontFamily: theme.font.body,
      fontSize: 12,
      color: homeInk.secondary,
    },
    ranges: { flexDirection: 'row', gap: 4, marginTop: 6 },
    range: {
      minWidth: 36,
      alignItems: 'center',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 12,
    },
    rangeOn: { backgroundColor: theme.colors.home.surface },
    rangeText: { fontFamily: theme.font.bodyBold, fontSize: 11, color: homeInk.secondary },
    rangeTextOn: { color: homeInk.text },
  })
);
