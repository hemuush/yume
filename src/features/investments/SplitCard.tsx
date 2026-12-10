import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { ListCard } from '@/components/SummaryCard';
import { theme } from '@/constants/theme';
import type { SplitPart } from '@/lib/portfolio';
import { themedStyles } from '@/theme/themedStyles';

/** Where the money sits: one bar split by holding (or kind), with each share named below it. */
export function SplitCard({ parts, compact = false }: { parts: SplitPart[]; compact?: boolean }) {
  const colour = (i: number) => theme.colors.splitPalette[i % theme.colors.splitPalette.length];
  // Compact: the bar with a one-line legend under it, no heading and no row per share.
  if (compact)
    return (
      <ListCard style={styles.compact}>
        <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {parts.map((p, i) => (
            <View key={p.key} style={{ flex: Math.max(p.share, 0.01), backgroundColor: colour(i) }} />
          ))}
        </View>
        <View style={styles.legend}>
          {parts.map((p, i) => (
            <View
              key={p.key}
              style={styles.legendItem}
              accessible
              accessibilityLabel={`${p.label}, ${Math.round(p.share * 100)} percent`}
            >
              <View style={[styles.smallDot, { backgroundColor: colour(i) }]} />
              <Text style={styles.legendText} numberOfLines={1}>
                {p.label} <Text style={styles.legendShare}>{Math.round(p.share * 100)}%</Text>
              </Text>
            </View>
          ))}
        </View>
      </ListCard>
    );
  return (
    <ListCard style={styles.card}>
      <Text style={styles.label}>Where it sits</Text>
      <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {parts.map((p, i) => (
          <View
            key={p.key}
            style={{
              flex: Math.max(p.share, 0.01),
              backgroundColor: theme.colors.splitPalette[i % theme.colors.splitPalette.length],
            }}
          />
        ))}
      </View>
      {parts.map((p, i) => (
        <View
          key={p.key}
          style={styles.legendRow}
          accessible
          accessibilityLabel={`${p.label}, ${Math.round(p.share * 100)} percent`}
        >
          <View
            style={[
              styles.dot,
              { backgroundColor: theme.colors.splitPalette[i % theme.colors.splitPalette.length] },
            ]}
          />
          <Text style={styles.legendName} numberOfLines={1}>
            {p.label}
          </Text>
          <Text style={styles.legendShare}>{Math.round(p.share * 100)}%</Text>
        </View>
      ))}
    </ListCard>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { padding: 12, gap: 8, marginTop: 10 },
    compact: { paddingHorizontal: 14, paddingVertical: 10, gap: 8, marginTop: 10 },
    legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
    smallDot: { width: 7, height: 7, borderRadius: 4 },
    legendText: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    label: { fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.textSecondary },
    bar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 3 },
    legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    dot: { width: 10, height: 10, borderRadius: 5 },
    legendName: {
      flex: 1,
      minWidth: 0,
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    legendShare: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textSecondary },
  })
);
