import { ChangedGlow } from '@/components/ChangedGlow';
import { Pressable, StyleSheet, View } from 'react-native';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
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
import { homeInk } from '@/theme/ink';
import { loanBarTone, loanGlyph, loanIcon, loanTint } from './loanIdentity';

/**
 * One open loan on the Loans screen. Money you borrowed is a slim row with the bar under the name, stacked with its
 * neighbours in one surface; it carries a Pay pill only when its EMI is late or due within a week. Money you lent is a
 * card of its own: icon, name, what is left, a thin bar, then the next payment with its Received pill.
 */
export function LoanTile({
  loan,
  hue,
  progress,
  divider,
  onPress,
  onPay,
}: {
  loan: Loan;
  hue: string;
  progress: LoanProgress | undefined;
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
  const footStyle = late ? styles.footLate : soon ? styles.footSoon : styles.foot;
  const label = `${loan.counterparty}, ${formatMoney(left)} ${borrowed ? 'left to repay' : 'owed to you'}${foot ? ', ' + foot : ''}`;
  if (borrowed) {
    const urgent = late || soon;
    return (
      <View style={divider && styles.divider}>
        <ChangedGlow
          id={`loan:${loan.id}`}
          signature={`${loan.outstandingPrincipalMinor}|${emi}|${dueDate}|${loan.counterparty}`}
          createdAt={loan.createdAt}
          radius={0}
        />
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
              <Text style={[styles.rowFoot, urgent && (pressing ? styles.rowLate : styles.rowSoon)]}>
                {foot}
              </Text>
              <Text style={styles.rowPaid}>{repaid} repaid</Text>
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
              <Text style={styles.payText}>{manyLate ? 'Pay oldest' : 'Pay'}</Text>
            </View>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.card, !dueDate && styles.noPayment]}>
      <ChangedGlow
        id={`loan:${loan.id}`}
        signature={`${loan.outstandingPrincipalMinor}|${emi}|${dueDate}|${loan.counterparty}`}
        createdAt={loan.createdAt}
        radius={theme.radius.xl}
      />
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Opens loan details"
        style={withPressed(styles.cardBody)}
      >
        <View style={styles.cardTop}>
          <View style={[styles.icon, { backgroundColor: loanTint(hue) }]}>
            <MaterialCommunityIcons name={loanIcon(loan) as McIconName} size={17} color={loanGlyph(hue)} />
          </View>
          <View style={styles.cardCopy}>
            <Text style={styles.name}>{loan.counterparty}</Text>
            <Text style={styles.sub}>Lent · {repaid} repaid</Text>
          </View>
          <CountUpAmount minor={left} style={styles.amount} />
        </View>
        <View
          style={styles.track}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <GrowFill
            animKey={`loan-repaid:${loan.id}`}
            pct={fraction * 100}
            style={[styles.fill, { backgroundColor: loanBarTone(hue) }]}
          />
        </View>
      </Pressable>
      {!!dueDate && (
        <View style={styles.cardFoot}>
          <Text style={footStyle}>{foot}</Text>
          <Pressable
            onPress={onPay}
            accessibilityRole="button"
            accessibilityLabel={`Mark received next EMI for ${loan.counterparty}`}
            accessibilityHint={`${formatMoney(emi)}, ${when}`}
            style={({ pressed }) => [styles.payHit, pressed && styles.pressed]}
          >
            <View style={styles.pay}>
              <Text style={styles.payText}>Received</Text>
            </View>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    icon: {
      width: 36,
      height: 36,
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    fill: { height: 6 },
    track: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: theme.colors.inkHairline },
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
    // minWidth, not only a basis: Yoga gives the one flexible child of a row a basis of 0, so the row never wrapped.
    cardCopy: { flexGrow: 1, flexShrink: 1, flexBasis: 120, minWidth: 120 },
    name: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: homeInk.text },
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
      paddingHorizontal: 18,
      paddingVertical: 7,
      borderRadius: 16,
      backgroundColor: theme.colors.action,
    },
    payText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.onInk },
    row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
    rowIcon: { backgroundColor: theme.colors.primaryTint },
    rowTrack: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: theme.colors.surfaceAlt },
    rowFill: { height: 6, backgroundColor: theme.colors.link },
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
      minWidth: 110,
      fontFamily: theme.font.bodyMedium,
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
