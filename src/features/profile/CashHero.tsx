import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { SCREEN } from '@/components/screenStyles';
import { SoftLight } from '@/components/SoftLight';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { formatMaskableMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';
import { ROW_LAYOUT } from '@/lib/animation';
import ReanimatedAnimated from 'react-native-reanimated';

interface MoneyShare {
  id: string;
  name: string;
  minor: number;
}

/** The bar's parts, biggest first: one blue stepping down to a pale one, not four colours. */
const SHARE_COLORS = () => {
  const { first, second, third, rest } = theme.colors.shares;
  return [first, second, third, rest];
};

/** A part too small to round to 1% still holds money. */
const percentLabel = (percent: number) => (percent === 0 ? '<1%' : `${percent}%`);

/** The three biggest accounts and "Other", as one bar with each part named under it. */
export function shareParts(shares: MoneyShare[]): (MoneyShare & { percent: number })[] {
  const held = shares.filter((s) => s.minor > 0).sort((a, b) => b.minor - a.minor);
  const shown =
    held.length > 4
      ? [
          ...held.slice(0, 3),
          { id: 'other', name: 'Other', minor: held.slice(3).reduce((n, s) => n + s.minor, 0) },
        ]
      : held;
  const total = shown.reduce((n, s) => n + s.minor, 0);
  // Never 100% while another part is beside it.
  const top = shown.length > 1 ? 99 : 100;
  return shown.map((s) => ({ ...s, percent: Math.min(top, Math.round((s.minor / total) * 100)) }));
}

function ShareBar({ shares }: { shares: MoneyShare[] }) {
  const parts = shareParts(shares);
  // Large text or a narrow screen: one name to a line, so none is cut.
  const stacked = useStacked();
  if (parts.length < 2) return null;
  const colors = SHARE_COLORS();
  return (
    <View
      style={styles.shares}
      accessible
      accessibilityLabel={`Where it sits: ${parts.map((p) => `${p.name} ${percentLabel(p.percent)}`).join(', ')}`}
    >
      <View style={styles.bar}>
        {parts.map((p, i) => (
          <ReanimatedAnimated.View
            key={p.id}
            layout={ROW_LAYOUT}
            style={[styles.barPart, { flexGrow: p.minor, backgroundColor: colors[i] }]}
          />
        ))}
      </View>
      <View style={styles.legend}>
        {parts.map((p, i) => (
          <View key={p.id} style={[styles.legendItem, stacked && styles.legendItemWide]}>
            <View style={[styles.dot, { backgroundColor: colors[i] }]} />
            <Text style={styles.legendName} numberOfLines={1}>
              {p.name}
            </Text>
            <Text style={styles.legendPercent}>{percentLabel(p.percent)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function CashHero({
  minor,
  label,
  sub,
  masked,
  shares = [],
  children,
}: {
  minor: number;
  label: string;
  sub: string;
  masked: boolean;
  /** Where the money sits, biggest first; drawn only for two or more, and never while amounts are hidden. */
  shares?: MoneyShare[];
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.block}>
      <View>
        <SoftLight />
        <Text style={styles.label}>{label}</Text>
        {masked ? (
          <Text style={styles.figure}>{formatMaskableMoney(0, { masked: true })}</Text>
        ) : (
          <CountUpAmount minor={minor} style={styles.figure} numberOfLines={1} adjustsFontSizeToFit />
        )}
        <Text style={styles.sub}>{sub}</Text>
      </View>
      {!masked && shares.length > 1 && <ShareBar shares={shares} />}
      <View style={styles.under}>{children}</View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // The tabs above already leave 12 under them.
    block: { marginHorizontal: SCREEN.gutter, marginTop: theme.space.row },
    label: FIGURE_LABEL,
    figure: { ...FIGURE, marginTop: 4 },
    sub: FIGURE_SUB,
    shares: { gap: 12, marginTop: 22 },
    // The same air under the figure whether or not the share bar is drawn between them.
    under: { marginTop: 16 },
    bar: { flexDirection: 'row', gap: 3, height: 10 },
    // A sliver stays visible however small its share.
    barPart: { flexBasis: 10, borderRadius: 5 },
    // Two even columns, each percentage at its column's right edge, so they line up down the legend.
    legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 7, width: '45%' },
    legendItemWide: { width: '100%' },
    dot: { width: 8, height: 8, borderRadius: 4 },
    legendName: {
      flex: 1,
      minWidth: 0,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
    },
    legendPercent: {
      fontFamily: theme.font.bodyBold,
      fontSize: 12,
      lineHeight: 17,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
  })
);
