import { View, StyleSheet } from 'react-native';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { ScaleButton } from '@/components/ScaleButton';
import type { McIconName } from '@/components/iconName';
import { screenStyles as h } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import type { Loan } from '@/types';
import { ROW_GAP, ROW_ICON } from '@/features/shared/rowMetrics';
import { themedStyles } from '@/theme/themedStyles';
import { loanGlyph, loanIcon } from './loanIdentity';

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
    <View style={styles.card}>
      {divider && <View style={[h.rowRule, styles.rule]} />}
      <ScaleButton
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${loan.counterparty}, paid off`}
        accessibilityHint="Opens loan details"
        style={styles.details}
      >
        <MaterialCommunityIcons
          accessible={false}
          name={loanIcon(loan) as McIconName}
          size={ROW_ICON}
          color={loanGlyph(hue)}
        />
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
    card: { paddingVertical: 4 },
    // Past the icon and its gap (16, tightened to 13.5).
    rule: { left: ROW_ICON + 13.5 },
    details: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: ROW_GAP },
    copy: { flex: 1, minWidth: 0 },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    sub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
  })
);
