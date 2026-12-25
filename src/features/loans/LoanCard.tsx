import { View, StyleSheet } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { ScaleButton } from '@/components/ScaleButton';
import type { McIconName } from '@/components/iconName';
import { theme } from '@/constants/theme';
import type { Loan } from '@/types';
import { themedStyles } from '@/theme/themedStyles';
import { loanGlyph, loanIcon, loanTint } from './loanIdentity';

/** One paid-off loan in the Closed list: its icon, name and "Paid off". Open loans are drawn by LoanTile. */
export function LoanCard({
  loan,
  hue,
  onPress,
  divider = false,
}: {
  loan: Loan;
  /** The loan's identity colour (loanHues). */
  hue: string;
  onPress: () => void;
  divider?: boolean;
}) {
  return (
    <View style={[styles.card, divider && styles.divider]}>
      <ScaleButton
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${loan.counterparty}, paid off`}
        accessibilityHint="Opens loan details"
        style={styles.details}
      >
        <View style={[styles.icon, { backgroundColor: loanTint(hue) }]}>
          <MaterialCommunityIcons name={loanIcon(loan) as McIconName} size={16} color={loanGlyph(hue)} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.name}>{loan.counterparty}</Text>
          <Text style={styles.sub}>Paid off</Text>
        </View>
      </ScaleButton>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 4 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    details: { minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    icon: {
      width: 34,
      height: 34,
      borderRadius: theme.radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: { flex: 1, flexBasis: 110, minWidth: 0 },
    name: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    sub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted, marginTop: 2 },
  })
);
