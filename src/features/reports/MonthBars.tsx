import { View, StyleSheet } from 'react-native';
import { Capsule, capsuleFill } from '@/components/Capsule';
import { DASHED_LINE, DashedLine } from '@/components/DashedLine';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { compactMoney } from '@/lib/compactMoney';
import { formatMoneyDisplay } from '@/lib/money';
import { shortMonth } from '@/lib/dateLabels';
import { themedStyles } from '@/theme/themedStyles';

const TRACK = 72;

/**
 * Monthly totals as capsules, each with its amount above and its month below: the period's own (last) month is in the
 * logo's coral, earlier ones in blue, "—" for an empty month, and a dashed line at the usual month when there is one.
 */
export function MonthBars({
  months,
  usualMinor,
}: {
  months: { month: string; totalMinor: number }[];
  usualMinor: number | null;
}) {
  const peak = Math.max(1, usualMinor ?? 0, ...months.map((m) => m.totalMinor));
  const last = months.length - 1;
  return (
    <View>
      <View style={styles.cols}>
        {months.map((m, i) => (
          <View
            key={m.month}
            style={styles.col}
            accessible
            accessibilityLabel={`${shortMonth(`${m.month}-01`)}: ${formatMoneyDisplay(m.totalMinor)}`}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              // Six share the card's width: larger, an amount would break in the middle.
              maxFontSizeMultiplier={1.1}
              style={[styles.value, i === last && styles.lastText]}
            >
              {m.totalMinor !== 0 ? compactMoney(m.totalMinor) : '—'}
            </Text>
            <Capsule share={Math.max(0, m.totalMinor) / peak} height={TRACK} on={i === last} />
          </View>
        ))}
        {usualMinor != null && usualMinor > 0 && (
          <View
            testID="usual-month"
            pointerEvents="none"
            style={[styles.usual, { bottom: capsuleFill(usualMinor / peak, TRACK) - DASHED_LINE / 2 }]}
          >
            <DashedLine />
          </View>
        )}
      </View>
      {/* Each bar above already says its month. */}
      <View style={styles.labels} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {months.map((m, i) => (
          <Text key={m.month} style={[styles.label, i === last && styles.lastText]}>
            {shortMonth(`${m.month}-01`)}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    cols: { flexDirection: 'row', gap: 8 },
    labels: { flexDirection: 'row', gap: 8, marginTop: 6 },
    col: { flex: 1, minWidth: 0, alignItems: 'center' },
    value: {
      maxWidth: '100%',
      marginBottom: 6,
      fontFamily: theme.font.body,
      fontVariant: ['tabular-nums'],
      fontSize: 11,
      lineHeight: 15,
      color: theme.colors.textSecondary,
    },
    label: {
      fontFamily: theme.font.body,
      fontSize: 11,
      flex: 1,
      textAlign: 'center',
      minHeight: 18,
      paddingTop: 3,
      color: theme.colors.textMuted,
    },
    lastText: { color: theme.colors.textPrimary, fontFamily: theme.font.bodyBold },
    usual: { position: 'absolute', left: 0, right: 0, height: DASHED_LINE },
  })
);
