import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { SCREEN } from '@/components/screenStyles';
import { LinearGradient } from 'expo-linear-gradient';
import { homeInk } from '@/features/home/homeInk';
import { theme } from '@/constants/theme';
import { formatMaskableMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';

export function CashHero({
  minor,
  label,
  sub,
  masked,
  children,
}: {
  minor: number;
  label: string;
  sub: string;
  masked: boolean;
  children?: React.ReactNode;
}) {
  return (
    <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={styles.card}>
      <View style={styles.top}>
        <View style={styles.topMain}>
          <Text style={styles.label}>{label}</Text>
          {masked ? (
            <Text style={styles.figure}>{formatMaskableMoney(0, { masked: true })}</Text>
          ) : (
            <CountUpAmount minor={minor} style={styles.figure} numberOfLines={1} adjustsFontSizeToFit />
          )}
        </View>
        <Text style={styles.sub}>{sub}</Text>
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
      borderRadius: 24,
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
      paddingBottom: 10,
    },
    topMain: { flexShrink: 1, minWidth: 0 },
    label: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 30,
      lineHeight: 35,
      letterSpacing: -0.2,
      fontVariant: ['tabular-nums'],
      color: homeInk.text,
    },
    sub: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12.5, color: homeInk.secondary },
  })
);
