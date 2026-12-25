import { Pressable, StyleSheet, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { GrowFill } from '@/components/GrowFill';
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
import { homeInk } from '@/features/home/homeInk';
import { loanBarTone, loanGlyph, loanIcon, loanTint } from './loanIdentity';

/**
 * One open loan on the Loans screen, in the two shapes the page uses. "card" is a loan that needs attention
 * (an EMI due within a week or late) or money you lent: icon, name, what is left, a thin bar, then the next EMI
 * with its Pay pill. "row" is a loan on schedule: one slim line with the bar under the name, no Pay pill (the
 * hero's strip and the detail sheet carry it), stacked with its neighbours in a single surface.
 */
export function LoanTile({
  loan,
  hue,
  progress,
  variant,
  divider,
  onPress,
  onPay,
}: {
  loan: Loan;
  hue: string;
  progress: LoanProgress | undefined;
  variant: 'card' | 'row';
  divider?: boolean;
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
  const when = !dueDate
    ? ''
    : late
      ? `Overdue ${lateDays}d`
      : days === 0
        ? 'today'
        : days === 1
          ? 'tomorrow'
          : weekdayDayMonthMaybeYear(dueDate);
  const count = progress ? `${progress.paidCount}/${progress.totalCount}` : '';
  const foot = !dueDate
    ? ''
    : `${late ? `${when} · ${formatMoney(emi)}` : `${borrowed ? 'EMI' : 'Next'} ${formatMoney(emi)} · ${when}`}${borrowed && count && !late ? ` · ${count}` : ''}`;
  const footStyle = late ? styles.footLate : soon ? styles.footSoon : styles.foot;
  const label = `${loan.counterparty}, ${formatMoney(left)} ${borrowed ? 'left to repay' : 'owed to you'}${foot ? ', ' + foot : ''}`;
  const icon = (size: number, glyph: number) => (
    <View style={[styles.icon, { width: size, height: size, backgroundColor: loanTint(hue) }]}>
      <MaterialCommunityIcons name={loanIcon(loan) as McIconName} size={glyph} color={loanGlyph(hue)} />
    </View>
  );
  const bar = (height: number) => (
    <View
      style={[styles.track, { height }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <GrowFill
        animKey={`loan-repaid:${loan.id}`}
        pct={fraction * 100}
        style={{ height, backgroundColor: loanBarTone(hue) }}
      />
    </View>
  );

  if (variant === 'row') {
    const urgent = borrowed && (late || soon);
    return (
      <View style={divider && styles.divider}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint="Opens loan details"
          style={withPressed(styles.row)}
        >
          <View style={[styles.icon, styles.rowIcon]}>
            <MaterialCommunityIcons name={loanIcon(loan) as McIconName} size={17} color={theme.colors.link} />
          </View>
          <View style={styles.rowBody}>
            <View style={styles.rowTop}>
              <Text style={styles.rowName}>{loan.counterparty}</Text>
              <Text style={styles.rowAmount}>{formatMoney(left)}</Text>
            </View>
            <View
              style={styles.rowTrack}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <GrowFill animKey={`loan-repaid:${loan.id}`} pct={fraction * 100} style={styles.rowFill} />
            </View>
            <View style={styles.rowTop}>
              <Text style={[styles.rowFoot, urgent && (late ? styles.rowLate : styles.rowSoon)]}>{foot}</Text>
              <Text style={styles.rowPaid}>{repaid} paid</Text>
            </View>
          </View>
        </Pressable>
        {urgent && (
          <Pressable
            onPress={onPay}
            accessibilityRole="button"
            accessibilityLabel={`Pay next EMI for ${loan.counterparty}`}
            accessibilityHint={`${formatMoney(emi)}, ${when}`}
            style={({ pressed }) => [styles.payHit, styles.rowPay, pressed && styles.pressed]}
          >
            <View style={styles.pay}>
              <Text style={styles.payText}>Pay</Text>
            </View>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.card, !dueDate && styles.noPayment]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Opens loan details"
        style={withPressed(styles.cardBody)}
      >
        <View style={styles.cardTop}>
          {icon(36, 17)}
          <View style={styles.cardCopy}>
            <Text style={styles.name}>{loan.counterparty}</Text>
            <Text style={styles.sub}>
              {borrowed ? `${(loan.interestRateAnnualBp / 100).toFixed(1)}% · ` : 'Lent · '}
              {repaid} repaid
            </Text>
          </View>
          <CountUpAmount minor={left} style={styles.amount} />
        </View>
        {bar(5)}
      </Pressable>
      {!!dueDate && (
        <View style={styles.cardFoot}>
          <Text style={footStyle}>{foot}</Text>
          <Pressable
            onPress={onPay}
            accessibilityRole="button"
            accessibilityLabel={`${borrowed ? 'Pay' : 'Mark received'} next EMI for ${loan.counterparty}`}
            accessibilityHint={`${formatMoney(emi)}, ${when}`}
            style={({ pressed }) => [styles.payHit, pressed && styles.pressed]}
          >
            <View style={styles.pay}>
              <Text style={styles.payText}>{borrowed ? 'Pay' : 'Received'}</Text>
            </View>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    icon: { borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    track: { borderRadius: 3, overflow: 'hidden', backgroundColor: theme.colors.inkHairline },
    pressed: { opacity: theme.opacity.pressed },
    card: {
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      paddingStart: 12,
      paddingEnd: 8,
      paddingTop: 10,
      ...theme.shadow.card,
    },
    cardBody: { paddingEnd: 4, gap: 8 },
    noPayment: { paddingBottom: 12 },
    cardTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
    cardCopy: { flexGrow: 1, flexShrink: 1, flexBasis: 120 },
    name: { fontFamily: theme.font.bodyBold, fontSize: 15, color: homeInk.text },
    sub: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    foot: { flex: 1, fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    footSoon: { flex: 1, fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.warnInk },
    footLate: { flex: 1, fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.expenseText },
    payHit: { minHeight: 46, minWidth: 44, justifyContent: 'center', paddingHorizontal: 2 },
    pay: {
      paddingHorizontal: 16,
      paddingVertical: 6,
      borderRadius: 16,
      backgroundColor: theme.colors.action,
    },
    payText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.onInk },
    row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
    rowIcon: { width: 34, height: 34, backgroundColor: theme.colors.primaryTint },
    rowTrack: { height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: theme.colors.surfaceAlt },
    rowFill: { height: 5, backgroundColor: theme.colors.link },
    rowSoon: { fontFamily: theme.font.bodyBold, color: theme.colors.warnInk },
    rowLate: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText },
    rowPaid: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    rowPay: { alignSelf: 'flex-end', marginEnd: 12 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: homeInk.divider },
    rowBody: { flex: 1, minWidth: 0, gap: 4, paddingVertical: 6 },
    rowTop: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: 8,
    },
    rowName: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 110,
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: homeInk.text,
    },
    rowAmount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    rowFoot: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
  })
);
