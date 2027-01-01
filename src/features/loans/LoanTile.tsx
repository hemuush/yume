import { ChangedGlow } from '@/components/ChangedGlow';
import { Pressable, StyleSheet, View } from 'react-native';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { ProgressRule } from '@/features/shared/ProgressRule';
import { ROW_GAP, ROW_ICON, ROW_TEXT } from '@/features/shared/rowMetrics';
import { LOAN_ATTENTION_DAYS } from './loanTotals';
import { CountUpAmount } from '@/components/CountUpAmount';
import type { McIconName } from '@/components/iconName';
import { theme } from '@/constants/theme';
import type { LoanProgress } from '@/db/loans';
import { weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { daysUntilIsoDate } from '@/lib/date';
import { percentText } from '@/lib/savingsGoalProgress';
import { payoffFraction } from '@/lib/loan';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { roundedMinor } from '@/lib/round';
import { themedStyles } from '@/theme/themedStyles';
import type { Loan } from '@/types';
import { loanGlyph, loanIcon } from './loanIdentity';

/**
 * One open loan on the Loans screen, as a row whose rule is how much is repaid. Money you borrowed carries a Pay button
 * only when its EMI is late or due within a week; money you lent always has Received beside its next payment.
 */
export function LoanTile({
  loan,
  hue,
  progress,
  onPress,
  onPay,
}: {
  loan: Loan;
  hue: string;
  progress: LoanProgress | undefined;
  onPress: () => void;
  onPay: () => void;
}) {
  const borrowed = loan.direction === 'borrowed';
  const fraction = payoffFraction(loan.principalMinor, loan.outstandingPrincipalMinor);
  // Never "100%" while something is still owed.
  const repaid = percentText(fraction, 1);
  const left = roundedMinor(loan.outstandingPrincipalMinor);
  const dueDate = progress ? progress.nextDueDate : loan.nextDueDate;
  const emi = progress?.nextEmiMinor ?? loan.emiAmountMinor;
  const days = dueDate ? daysUntilIsoDate(dueDate) : 0;
  const lateDays = -days;
  const late = lateDays > 0;
  const soon = !!dueDate && !late && days <= LOAN_ATTENTION_DAYS;
  // More than one late: the count and the total, as Scheduled says it.
  const manyLate = borrowed && (progress?.overdueCount ?? 0) > 1 ? progress!.overdueCount! : 0;
  const when = !dueDate
    ? ''
    : late
      ? manyLate
        ? `${manyLate} EMIs overdue`
        : `Overdue by ${lateDays} ${lateDays === 1 ? 'day' : 'days'}`
      : days === 0
        ? 'today'
        : days === 1
          ? 'tomorrow'
          : weekdayDayMonthMaybeYear(dueDate);
  const foot = !dueDate
    ? ''
    : `${late ? `${when} · ${formatMoney(manyLate ? progress!.overdueMinor! : emi)}` : `${borrowed ? 'EMI' : 'Next'} ${formatMoney(emi)} · ${when}`}${borrowed && progress && !late ? ` · ${progress.paidCount}/${progress.totalCount}` : ''}`;
  // An EMI due today is as pressing as a late one, in the same red as on Home and Plan.
  const pressing = late || days === 0;
  const label = `${loan.counterparty}, ${formatMoney(left)} ${borrowed ? 'left to repay' : 'owed to you'}${foot ? ', ' + foot : ''}`;
  // Lent money can always be marked received; an EMI of yours offers Pay once it is late or close.
  const urgent = late || soon;
  const action = borrowed ? (urgent ? (manyLate ? 'Pay oldest' : 'Pay') : null) : dueDate ? 'Received' : null;
  const footTone = [
    styles.foot,
    urgent && styles.footStrong,
    urgent && (pressing ? styles.late : styles.soon),
  ];
  return (
    <View>
      <ChangedGlow
        id={`loan:${loan.id}`}
        signature={`${loan.outstandingPrincipalMinor}|${emi}|${dueDate}|${loan.counterparty}`}
        createdAt={loan.createdAt}
        radius={0}
      />
      <View style={styles.row}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint="Opens loan details"
          style={withPressed(styles.body)}
        >
          <MaterialCommunityIcons
            accessible={false}
            name={loanIcon(loan) as McIconName}
            size={ROW_ICON}
            color={loanGlyph(hue)}
          />
          <View style={styles.copy}>
            <View style={styles.line}>
              <Text style={styles.name}>{loan.counterparty}</Text>
              {borrowed ? (
                <Text style={styles.amount}>{formatMoney(left)}</Text>
              ) : (
                <CountUpAmount minor={left} style={styles.amount} />
              )}
            </View>
            <View style={styles.line}>
              {borrowed ? (
                <>
                  <Text style={footTone}>{foot}</Text>
                  <Text style={styles.repaid}>{repaid} repaid</Text>
                </>
              ) : (
                <Text style={styles.foot}>Lent · {repaid} repaid</Text>
              )}
            </View>
            {!borrowed && !!foot && <Text style={footTone}>{foot}</Text>}
          </View>
        </Pressable>
        {action && (
          <Pressable
            onPress={onPay}
            accessibilityRole="button"
            accessibilityLabel={`${borrowed ? 'Pay' : 'Mark received'} next EMI for ${loan.counterparty}`}
            accessibilityHint={`${formatMoney(emi)}, ${when}`}
            style={withPressed(styles.payHit)}
          >
            <View style={styles.pay}>
              <Text style={styles.payText}>{action}</Text>
            </View>
          </Pressable>
        )}
      </View>
      <ProgressRule animKey={`loan-repaid:${loan.id}`} pct={fraction * 100} style={styles.rule} />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    body: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 54,
      paddingVertical: theme.space.row,
    },
    copy: { flex: 1, minWidth: 0 },
    line: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      columnGap: 8,
    },
    // minWidth, not only a basis: Yoga gives the one flexible child of a row a basis of 0, so the row never wrapped.
    name: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 90,
      minWidth: 90,
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    amount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    foot: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    footStrong: { fontFamily: theme.font.bodyMedium },
    soon: { color: theme.colors.warnInk },
    late: { color: theme.colors.expenseText },
    repaid: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    payHit: { minHeight: 48, minWidth: 48, justifyContent: 'center' },
    pay: {
      minHeight: 36,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 14,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    payText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    rule: { marginLeft: ROW_TEXT },
  })
);
