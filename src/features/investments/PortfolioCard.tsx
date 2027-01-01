import { theme } from '@/constants/theme';
import { ChoiceRow } from '@/components/ChoiceRow';
import { memo, useMemo, useState } from 'react';
import { useStacked } from '@/hooks/useStacked';
import { StyleSheet } from 'react-native';
import { seriesSince, type SeriesPoint } from '@/lib/portfolio';
import { PortfolioChart } from './PortfolioChart';
import { themedStyles } from '@/theme/themedStyles';

type Range = '1m' | '6m' | '1y' | 'all';
const RANGE_MONTHS: Record<Range, number | null> = { '1m': 1, '6m': 6, '1y': 12, all: null };
const CHIPS: { label: string; value: Range }[] = [
  { label: '1M', value: '1m' },
  { label: '6M', value: '6m' },
  { label: '1Y', value: '1y' },
  { label: 'All', value: 'all' },
];

/**
 * The trend under the hero's figure: worth against money put in over the chosen stretch. Which stretch is chosen is this
 * card's own state, so switching it draws the card, not the whole page.
 */
export const PortfolioCard = memo(function PortfolioCard({
  series,
  today,
  currency,
  masked,
}: {
  series: SeriesPoint[];
  today: string;
  currency: string;
  masked: boolean;
}) {
  const stacked = useStacked();
  const [range, setRange] = useState<Range>('1y');
  const shown = useMemo(() => seriesSince(series, RANGE_MONTHS[range], today), [series, range, today]);
  // Nothing to draw at all. A range with too little in it keeps its chips, so another can be picked.
  if (series.length < 2) return null;
  return (
    <PortfolioChart
      range={range}
      points={shown}
      currency={currency}
      masked={masked}
      color={theme.colors.data}
      controls={
        // A set width: beside the key the row has none of its own, and its equal chips would shrink to nothing.
        <ChoiceRow
          onTile
          label="Portfolio range"
          options={CHIPS}
          value={range}
          onChange={setRange}
          style={stacked ? styles.chipsStacked : styles.chips}
        />
      }
    />
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    // Four chips of 44, the smallest a finger can be asked to hit.
    chips: { width: 176 },
    // A row of its own at large text, where four chips need the width.
    chipsStacked: { width: '100%' },
  })
);
