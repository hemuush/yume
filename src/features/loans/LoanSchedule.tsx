import { useMemo, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Collapsible } from '@/components/Collapsible';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { allocateRoundedMinor } from '@/lib/round';
import { dayMonthYear } from '@/lib/dateLabels';
import { haptics } from '@/lib/haptics';
import type { LoanPayment } from '@/types';
import { styles as shared } from './loans.styles';
import { groupScheduleByYear, currentScheduleYear } from './scheduleYears';
import { isOverdueInstallment, isUnpaidInstallment, nextUnpaidInstallment } from './installmentStatus';
import { toLocalIsoDate } from '@/lib/date';
import { shade } from '@/lib/color';
import { useAccent } from '@/theme/AccentContext';
import { softTint } from '@/components/softTint';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { SheetLink } from '@/components/SheetActions';

const YEAR_BATCH = 5;

function Marker({ status, isNext }: { status: LoanPayment['status']; isNext: boolean }) {
  const { accent } = useAccent();
  if (status === 'paid' || status === 'prepaid') {
    return (
      <View style={[styles.marker, styles.markerPaid]}>
        <MaterialCommunityIcons name="check" size={14} color={theme.colors.incomeText} />
      </View>
    );
  }
  return (
    <View
      style={[styles.marker, isNext ? [styles.markerNext, { borderColor: accent }] : styles.markerFuture]}
    />
  );
}

/**
 * Every EMI, a year at a time. The year the next EMI falls in starts open;
 * the others are one tap away, so a 240-month loan doesn't open as a wall of rows.
 */
export function LoanSchedule({
  schedule,
  direction = 'borrowed',
}: {
  schedule: LoanPayment[];
  direction?: 'borrowed' | 'lent';
}) {
  const stacked = useStacked();
  const years = useMemo(() => groupScheduleByYear(schedule), [schedule]);
  const nextId = nextUnpaidInstallment(schedule)?.id;
  const todayIso = toLocalIsoDate(new Date());
  const [toggled, setToggled] = useState<Record<number, boolean>>({});
  // Years whose already-paid EMIs the person opened.
  const [showPaid, setShowPaid] = useState<Record<number, boolean>>({});
  // The year under the finger, built before its tap lands.
  const [warmYear, setWarmYear] = useState<number | null>(null);
  const startYear = currentScheduleYear(years);
  const [earlierCount, setEarlierCount] = useState(1);
  const [laterCount, setLaterCount] = useState(YEAR_BATCH - 2);
  const currentIndex = years.findIndex((year) => year.year === startYear);
  const firstIndex = Math.max(0, currentIndex - earlierCount);
  const endIndex = currentIndex + 1 + laterCount;
  const { accent } = useAccent();

  const row = (p: LoanPayment) => {
    // Principal and interest rounded so they add up to the rounded EMI exactly
    // (the stored paise components already sum to it; this keeps that true on screen).
    const [dispPrincipal, dispInterest] = allocateRoundedMinor(
      [p.principalComponentMinor, p.interestComponentMinor],
      p.emiAmountMinor
    );
    const isNext = p.id === nextId;
    const overdue = isOverdueInstallment(p, todayIso);
    return (
      <View
        key={p.id}
        style={[
          shared.scheduleRow,
          styles.row,
          isNext && [styles.rowNext, { backgroundColor: shade(accent, 95) }],
        ]}
      >
        <Marker status={p.status} isNext={isNext} />
        <View style={styles.content}>
          <View style={[styles.payment, stacked && styles.paymentStacked]}>
            <View style={styles.description}>
              <Text style={shared.rowLabel}>
                #{p.installmentNumber} · {dayMonthYear(p.dueDate)}
              </Text>
              <Text style={shared.rowSub}>
                Principal {formatMoney(dispPrincipal)} · Interest {formatMoney(dispInterest)}
              </Text>
              {p.status === 'paid' && (
                <Text style={shared.rowSub}>
                  {p.paidDate
                    ? `${direction === 'lent' ? 'Received' : 'Paid'} ${dayMonthYear(p.paidDate)}`
                    : p.transactionId
                      ? 'Recorded payment · date unavailable'
                      : 'Paid before tracking · no account entry'}
                </Text>
              )}
            </View>
            <View style={[styles.amount, stacked && styles.amountStacked]}>
              <Text style={shared.rowValue}>{formatMoney(p.emiAmountMinor)}</Text>
              {overdue ? (
                <Text style={[shared.statusTag, styles.overdueTag]}>Overdue</Text>
              ) : isNext ? (
                <Text style={[shared.statusTag, styles.nextTag]}>Next</Text>
              ) : p.status === 'prepaid' ? (
                <Text style={shared.statusTag}>{p.status}</Text>
              ) : null}
            </View>
          </View>
        </View>
      </View>
    );
  };

  return (
    <>
      {firstIndex > 0 && (
        <SheetLink
          danger={false}
          label="Show earlier years"
          onPress={() => setEarlierCount((count) => count + YEAR_BATCH)}
        />
      )}
      {years.slice(firstIndex, endIndex).map((y) => {
        const open = (y.year === startYear) !== !!toggled[y.year];
        // A year with EMIs still to pay opens on those: the ones already paid fold into one line, so the next EMI is in view.
        const donePayments = y.payments.filter((p) => !isUnpaidInstallment(p));
        const unpaid = y.payments.filter(isUnpaidInstallment);
        const foldable = donePayments.length > 0 && unpaid.length > 0;
        const folded = foldable && !showPaid[y.year];
        // The paid ones glide open above the rest; a year where they are mixed in keeps its date order instead.
        const paidFirst =
          foldable && y.payments.slice(0, donePayments.length).every((p) => !isUnpaidInstallment(p));
        return (
          <View key={y.year}>
            <Pressable
              onPressIn={() => setWarmYear(y.year)}
              onPress={() => {
                haptics.tap();
                setToggled((t) => ({ ...t, [y.year]: !t[y.year] }));
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              style={({ pressed }) => [
                styles.yearHead,
                pressed && { backgroundColor: softTint(accent, 0.2) },
              ]}
            >
              <Text style={styles.year}>{y.year}</Text>
              <Text style={styles.yearSub}>
                {y.paidCount} of {y.payments.length} paid
              </Text>
              <View style={{ flex: 1 }} />
              <MaterialCommunityIcons
                name={open ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={theme.colors.textMuted}
              />
            </Pressable>
            <Collapsible open={open} warm={warmYear === y.year} estimate={y.payments.length * 48}>
              {() => (
                <View>
                  {folded && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        haptics.tap();
                        setShowPaid((v) => ({ ...v, [y.year]: true }));
                      }}
                      style={({ pressed }) => [
                        styles.paidFold,
                        pressed && { opacity: theme.opacity.pressed },
                      ]}
                    >
                      <Text style={styles.paidFoldText}>
                        {donePayments.length} {direction === 'lent' ? 'received' : 'paid'} · Show
                      </Text>
                    </Pressable>
                  )}
                  {paidFirst && (
                    <Collapsible open={!folded}>{() => <View>{donePayments.map(row)}</View>}</Collapsible>
                  )}
                  {(folded || paidFirst ? unpaid : y.payments).map(row)}
                </View>
              )}
            </Collapsible>
          </View>
        );
      })}
      {endIndex < years.length && (
        <SheetLink
          danger={false}
          label="Show later years"
          onPress={() => setLaterCount((count) => count + YEAR_BATCH)}
        />
      )}
    </>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    yearHead: {
      minHeight: 44,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.borderSoft,
    },
    year: { fontFamily: theme.font.roundedBold, fontSize: 15, color: theme.colors.textPrimary },
    yearSub: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textMuted },
    paidFold: {
      minHeight: 44,
      justifyContent: 'center',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.borderSoft,
    },
    paidFoldText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textSecondary },
    row: { gap: 12 },
    content: { flex: 1, minWidth: 0 },
    payment: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    paymentStacked: { flexDirection: 'column', alignItems: 'stretch' },
    description: { flex: 1, minWidth: 0 },
    amount: { alignItems: 'flex-end', flexShrink: 1 },
    amountStacked: { alignItems: 'flex-start' },
    rowNext: {
      borderRadius: theme.radius.md,
      paddingHorizontal: 10,
    },
    marker: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
    markerPaid: { backgroundColor: theme.colors.incomeTint },
    markerNext: { borderWidth: 2 },
    markerFuture: { borderWidth: 1.5, borderColor: theme.colors.borderSoft },
    overdueTag: { color: theme.colors.expenseText, backgroundColor: theme.colors.expenseTint },
    nextTag: { color: theme.colors.textPrimary, backgroundColor: theme.colors.surface },
  })
);
