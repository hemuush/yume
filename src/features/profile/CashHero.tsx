import { View, StyleSheet } from 'react-native';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { SCREEN } from '@/components/screenStyles';
import { LinearGradient } from 'expo-linear-gradient';
import { homeInk } from '@/theme/ink';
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

/** The colours the bar's parts take in turn: the logo's blues and dot, then a quiet one for the rest. */
const SHARE_COLORS = () => {
  const { link, primary, secondary, coral, inkOff } = theme.colors;
  // In dark mode the two blues are one, so the second part turns mint.
  return [link, primary === link ? secondary : primary, coral, inkOff];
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
  // A count with notes after it is too long for the label's row, so it takes its own line under the figure.
  const long = sub.includes('·');
  return (
    <LinearGradient colors={[theme.colors.home.selected, theme.colors.primaryTint]} style={styles.card}>
      <View style={styles.top}>
        <View style={styles.topMain}>
          <View style={styles.labelRow}>
            <MaterialCommunityIcons
              accessible={false}
              name={masked ? 'eye-off-outline' : 'wallet-outline'}
              size={17}
              color={homeInk.link}
            />
            <Text style={styles.label}>{label}</Text>
            {!long && <Text style={styles.sub}>{sub}</Text>}
          </View>
          {masked ? (
            <Text style={styles.figure}>{formatMaskableMoney(0, { masked: true })}</Text>
          ) : (
            <CountUpAmount minor={minor} style={styles.figure} numberOfLines={1} adjustsFontSizeToFit />
          )}
          {long && <Text style={styles.sub}>{sub}</Text>}
        </View>
        {!masked && shares.length > 1 && <ShareBar shares={shares} />}
      </View>
      {children}
    </LinearGradient>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      // Home's washed card, as on Budgets, Goals and the other money screens.
      borderRadius: theme.radius.xl,
      overflow: 'hidden',
      marginTop: 8,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    top: {
      gap: 3,
      paddingHorizontal: 14,
      paddingTop: 10,
      paddingBottom: 8,
    },
    topMain: { flexShrink: 1, minWidth: 0 },
    labelRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, alignItems: 'center' },
    label: {
      flexGrow: 1,
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: homeInk.secondary,
    },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -0.8,
      fontVariant: ['tabular-nums'],
      color: homeInk.text,
    },
    shares: { gap: 7, marginTop: 6, marginBottom: 2 },
    bar: { flexDirection: 'row', gap: 3, height: 8 },
    // A sliver stays visible however small its share.
    barPart: { flexBasis: 6, borderRadius: 5 },
    // Two even columns, so the percentages line up.
    legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 3 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4, width: '46%' },
    legendItemWide: { width: '100%' },
    dot: { width: 8, height: 8, borderRadius: 4 },
    legendName: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 11, color: homeInk.text },
    legendPercent: { fontFamily: theme.font.body, fontSize: 11, color: homeInk.secondary },
    sub: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
  })
);
