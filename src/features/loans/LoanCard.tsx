import { View, StyleSheet } from 'react-native';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Text } from '@/components/Text';
import { ScaleButton } from '@/components/ScaleButton';
import { screenStyles as h } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import type { Loan } from '@/types';
import { ROW_GAP } from '@/components/rowMetrics';
import { themedStyles } from '@/theme/themedStyles';
import { loanIcon } from './loanIdentity';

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
      {divider && <View style={h.rowRule} />}
      <ScaleButton
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${loan.counterparty}, paid off`}
        accessibilityHint="Opens loan details"
        style={styles.details}
      >
        <CategoryIcon name={loanIcon(loan)} color={hue} />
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
    card: { paddingVertical: 6 },
    details: { minHeight: 48, flexDirection: 'row', alignItems: 'center', columnGap: ROW_GAP },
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
