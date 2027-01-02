import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { homeInk } from '@/theme/ink';
import { themedStyles } from '@/theme/themedStyles';

const HEIGHT = 10;
/** The space between two parts of the bar. */
const GAP = 3;
/** A part with very little in it still shows as a short round mark. */
const MIN_PART = 6;
/** How faint the parts not picked go while one is. */
const DIM = 0.3;

/** The month's money in parts of the bar, each a fraction of what it had to spend (from heroSlices). */
export interface MonthShares {
  spent: number;
  saved: number;
  due: number;
  free: number;
}
export type MonthShareKey = 'spent' | 'saved' | 'due';

/**
 * One rounded bar across the page, split into what this month's money went to: spent, saved, bills still to pay, and
 * what is free (white, at the end), each in the colour of its figure under it. While a figure is picked its part stays
 * and the others fade. A part with nothing in it is left out.
 */
export const MonthBar = memo(function MonthBar({
  shares,
  focus = null,
  label,
}: {
  shares: MonthShares;
  focus?: MonthShareKey | null;
  /** What the bar says to a screen reader. */
  label: string;
}) {
  const ink = homeInk;
  const parts = [
    { key: 'spent', share: shares.spent, color: ink.shareSpent },
    { key: 'saved', share: shares.saved, color: ink.shareSaved },
    { key: 'due', share: shares.due, color: ink.shareDue },
    { key: 'free', share: shares.free, color: ink.shareFree },
  ].filter((p) => p.share > 0);
  return (
    <View style={styles.bar} accessible accessibilityRole="image" accessibilityLabel={label}>
      {parts.map((p) => (
        <View
          key={p.key}
          testID={`month-bar-${p.key}`}
          style={[
            styles.part,
            { flexGrow: p.share, backgroundColor: p.color },
            p.key === 'free' && styles.free,
            focus != null && p.key !== focus && p.key !== 'free' && styles.dim,
          ]}
        />
      ))}
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    bar: { flexDirection: 'row', height: HEIGHT, gap: GAP },
    part: { flexBasis: 0, minWidth: MIN_PART, height: HEIGHT, borderRadius: HEIGHT / 2 },
    // White on the pale page: an edge so it still reads as part of the bar.
    free: { borderWidth: 1, borderColor: homeInk.barEdge },
    dim: { opacity: DIM },
  })
);
