import { ChoiceRow } from '@/components/ChoiceRow';
import { memo, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { homeInk } from '@/features/home/homeInk';
import { ListCard } from '@/components/SummaryCard';
import { SegmentedControl } from '@/components/SegmentedControl';
import { theme } from '@/constants/theme';
import { seriesSince, type SeriesPoint } from '@/lib/portfolio';
import { PortfolioChart } from './PortfolioChart';
import { themedStyles } from '@/theme/themedStyles';

type Range = '1m' | '6m' | '1y' | 'all';
const RANGE_MONTHS: Record<Range, number | null> = { '1m': 1, '6m': 6, '1y': 12, all: null };
// Inside the hero card the stretches are small chips.
const CHIPS: { label: string; value: Range }[] = [
  { label: '1M', value: '1m' },
  { label: '6M', value: '6m' },
  { label: '1Y', value: '1y' },
  { label: 'All', value: 'all' },
];
const OPTIONS: { label: string; value: Range }[] = [
  { label: '6 months', value: '6m' },
  { label: '1 year', value: '1y' },
  { label: 'All', value: 'all' },
];

/**
 * The trend card: worth against money put in over the chosen stretch. Which stretch is chosen is this card's own state,
 * so switching it draws the card, not the whole page.
 */
export const PortfolioCard = memo(function PortfolioCard({
  series,
  today,
  currency,
  masked,
  bare = false,
}: {
  series: SeriesPoint[];
  today: string;
  currency: string;
  masked: boolean;
  /** Drawn inside the hero card (chart and chips, no card of its own) rather than as a card of its own. */
  bare?: boolean;
}) {
  const [range, setRange] = useState<Range>('1y');
  const shown = useMemo(() => seriesSince(series, RANGE_MONTHS[range], today), [series, range, today]);
  // Nothing to draw at all. A range with too little in it keeps its chips, so another can be picked.
  if (series.length < 2) return null;
  if (bare)
    return (
      <View>
        <PortfolioChart
          points={shown}
          currency={currency}
          masked={masked}
          color={homeInk.link}
          controls={
            // A set width: beside the key the row has none of its own, and its equal chips would shrink to nothing.
            <ChoiceRow
              label="Portfolio range"
              options={CHIPS}
              value={range}
              onChange={setRange}
              style={styles.chips}
            />
          }
        />
      </View>
    );
  return (
    <ListCard style={styles.card}>
      <SegmentedControl options={OPTIONS} value={range} onChange={setRange} />
      <PortfolioChart points={shown} currency={currency} masked={masked} color={theme.colors.ink} />
    </ListCard>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    // Cards sit on the screen gutter like every other screen's.
    card: { padding: 12, gap: 8, marginTop: 10 },
    chips: { width: 160 },
  })
);
