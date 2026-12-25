import { View, StyleSheet } from 'react-native';
import { Text } from './Text';
import { SCREEN } from './screenStyles';
import { theme } from '@/constants/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { homeInk } from '@/features/home/homeInk';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

export type BalanceIcon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export function BalanceLabel({ icon, children }: { icon?: BalanceIcon; children: React.ReactNode }) {
  return (
    <View style={balanceStyles.caption}>
      {icon && <MaterialCommunityIcons accessible={false} name={icon} size={17} color={homeInk.link} />}
      <Text style={balanceStyles.label}>{children}</Text>
    </View>
  );
}

/** Shared by the budget, goal and investment overviews. Keep values beside labels at large text sizes. */
export function BalanceFact({
  label,
  value,
  color,
  divider,
}: {
  label: string;
  value: string;
  color?: string;
  divider?: boolean;
}) {
  const stacked = useStacked();
  return (
    <View
      style={[balanceStyles.fact, stacked && balanceStyles.factStacked, divider && balanceStyles.factDivider]}
    >
      <Text style={balanceStyles.factLabel}>{label}</Text>
      <Text
        style={[balanceStyles.factValue, color ? { color } : null]}
        numberOfLines={stacked ? undefined : 1}
        adjustsFontSizeToFit={!stacked}
      >
        {value}
      </Text>
    </View>
  );
}

export const balanceStyles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      paddingHorizontal: 14,
      paddingTop: 10,
      paddingBottom: 10,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    lead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
    leadStacked: { flexDirection: 'column', gap: 4 },
    leadText: { flexShrink: 1, minWidth: 0 },
    caption: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    label: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 13, color: homeInk.secondary },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 30,
      lineHeight: 35,
      letterSpacing: -1,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    facts: {
      flexDirection: 'row',
      marginTop: 8,
      paddingTop: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: homeInk.divider,
    },
    factsStacked: { flexDirection: 'column', gap: 6 },
    fact: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 3 },
    factStacked: {
      flex: 0,
      paddingHorizontal: 0,
      flexDirection: 'row',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 4,
    },
    factDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: homeInk.divider },
    factLabel: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    factValue: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
  })
);
