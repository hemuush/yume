import { chartColor } from '@/lib/categoryTone';
import { hexToRgba } from '@/lib/color';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { sharePct } from '@/lib/format';
import { visitsLine } from './visits';
import { themedStyles } from '@/theme/themedStyles';

interface SplitItem {
  key: string;
  name: string;
  minor: number;
  /** How many entries; the visits line only shows past one. */
  count?: number;
  /** A grouped "rest" line says how often but has no usual amount. */
  visits?: string;
  /** The place's own colour (as in Reports); without it the category colour in steps. */
  color?: string;
}

// Alpha steps of the category colour, strongest first, so the segments read as one family.
const TONES = [1, 0.7, 0.5, 0.35, 0.25];
const tone = (color: string, i: number) => hexToRgba(chartColor(color), TONES[Math.min(i, TONES.length - 1)]);
const colorOf = (item: SplitItem, color: string, i: number) =>
  item.color ? chartColor(item.color) : tone(color, i);

/** A row per place, its share then its amount; the bar under it is that share drawn. */
export function SplitBreakdown({
  items,
  totalMinor,
  color,
}: {
  items: SplitItem[];
  totalMinor: number;
  color: string;
}) {
  // Refunds can leave the category below its own rows: shares are then of the rows, so none passes 100%.
  const shareOf = Math.max(
    totalMinor,
    items.reduce((sum, s) => sum + s.minor, 0)
  );
  return (
    <View>
      <View>
        {items.map((s, i) => {
          const visits = s.visits ?? (s.count && s.count > 1 ? visitsLine(s.count, s.minor) : undefined);
          return (
            <View key={s.key}>
              <View style={styles.row}>
                <View style={[styles.dot, { backgroundColor: colorOf(s, color, i) }]} />
                <View style={styles.names}>
                  <Text style={styles.name} numberOfLines={2}>
                    {s.name}
                  </Text>
                  {!!visits && <Text style={styles.visits}>{visits}</Text>}
                </View>
                <Text style={styles.share}>{shareOf > 0 ? sharePct(s.minor / shareOf) : ''}</Text>
                <Text style={styles.amount}>{formatMoney(s.minor)}</Text>
              </View>
              {/* The bar under a row is its share. */}
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    { width: `${shareOf > 0 ? Math.max(0, (s.minor / shareOf) * 100) : 0}%` },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 50,
      paddingVertical: theme.space.row,
    },
    dot: { width: 8, height: 8, borderRadius: 4 },
    names: { flex: 1, minWidth: 0 },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    visits: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    share: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
    track: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: theme.colors.track },
    fill: { height: 6, borderRadius: 3, backgroundColor: theme.colors.data },
    amount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
      minWidth: 62,
      textAlign: 'right',
    },
  })
);
