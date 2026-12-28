import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Collapsible } from '@/components/Collapsible';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import type { ExpectedRefund } from '@/db/refundTracking';
import { haptics } from '@/lib/haptics';
import { usePrivacy } from '@/theme/PrivacyContext';
import { theme } from '@/constants/theme';
import { formatMaskableMoney, formatMoney } from '@/lib/money';
import { dayMonth } from '@/lib/dateLabels';
import { toLocalIsoDate } from '@/lib/date';
import { withPressed } from '@/lib/pressed';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

/** One refund's row, the same height as a bill's. */
const ROW_HEIGHT = 56;

/**
 * The pending refunds under Home's Upcoming: one refund is its own row, several read as one total that opens into the
 * list.
 */
export function HomeRefunds({
  refunds,
  failed,
  openingId,
  onOpen,
  onRetry,
}: {
  refunds: ExpectedRefund[];
  failed: boolean;
  openingId?: string | null;
  onOpen?: (transactionId: string) => void;
  onRetry?: () => void;
}) {
  const { hideAmounts } = usePrivacy();
  const [expanded, setExpanded] = useState(false);
  const [warm, setWarm] = useState(false);
  const today = toLocalIsoDate(new Date());
  const ordered = [...refunds].sort(
    (a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || a.id.localeCompare(b.id)
  );
  const describe = (r: ExpectedRefund) => {
    const overdue = r.dueDate != null && r.dueDate < today;
    const date =
      r.dueDate == null
        ? 'No expected date'
        : r.dueDate === today
          ? 'Expected today'
          : `${overdue ? 'Overdue' : 'Expected'} · ${dayMonth(r.dueDate)}`;
    const amount = formatMaskableMoney(r.remainingMinor, {
      currency: r.currency,
      masked: hideAmounts && !!r.isSensitive,
    });
    return { overdue, date, amount };
  };
  if (failed)
    return (
      <View style={styles.body}>
        <Text style={styles.title}>Couldn’t load refunds</Text>
        <PrimaryButton title="Retry refunds" variant="secondary" compact onPress={() => onRetry?.()} />
      </View>
    );
  // Amounts in a sensitive category stay out of the total while amounts are hidden, and a masked figure stands in
  // for them.
  if (ordered.length > 1) {
    const totals = new Map<string, number>();
    let hiddenSome = false;
    for (const r of ordered) {
      if (hideAmounts && r.isSensitive) hiddenSome = true;
      else totals.set(r.currency, (totals.get(r.currency) ?? 0) + r.remainingMinor);
    }
    const parts = [...totals].map(([currency, minor]) => formatMoney(minor, currency));
    if (hiddenSome) parts.push(formatMaskableMoney(0, { masked: true }));
    const total = parts.join(' + ');
    return (
      <View>
        <Pressable
          onPressIn={() => setWarm(true)}
          onPress={() => {
            haptics.tap();
            setExpanded((v) => !v);
          }}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${total} refunds pending across ${ordered.length} purchases`}
          style={withPressed(styles.row)}
        >
          <View style={styles.icon}>
            <Feather name="corner-down-left" size={18} color={theme.colors.ink} />
          </View>
          <View style={styles.copy}>
            <Text style={styles.title}>{`${total} refunds pending`}</Text>
            <Text style={styles.hint}>{`${ordered.length} purchases · excluded from balance`}</Text>
          </View>
          <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.textMuted} />
        </Pressable>
        <Collapsible open={expanded} warm={warm} estimate={ordered.length * ROW_HEIGHT}>
          {() =>
            ordered.map((r) => {
              const { overdue, date, amount } = describe(r);
              return (
                <Pressable
                  key={r.id}
                  onPress={() => onOpen?.(r.transactionId)}
                  disabled={!!openingId || !onOpen}
                  accessibilityRole="button"
                  accessibilityLabel={`${r.label}, ${amount} remaining, ${date}`}
                  accessibilityState={{
                    disabled: !!openingId || !onOpen,
                    busy: openingId === r.transactionId,
                  }}
                  style={withPressed(styles.row)}
                >
                  {/* Holds the mark’s place, so each purchase starts where the total above it does. */}
                  <View style={styles.icon} />
                  <View style={styles.copy}>
                    <Text style={styles.title}>{r.label}</Text>
                    <Text style={[styles.hint, overdue && styles.overdue]}>
                      {openingId === r.transactionId ? 'Opening…' : date}
                    </Text>
                  </View>
                  <Text style={styles.amount}>{amount}</Text>
                  <Feather name="chevron-right" size={16} color={theme.colors.textMuted} />
                </Pressable>
              );
            })
          }
        </Collapsible>
      </View>
    );
  }
  const [r] = ordered;
  if (!r) return null;
  const { overdue, date, amount } = describe(r);
  return (
    <Pressable
      onPress={() => onOpen?.(r.transactionId)}
      disabled={!!openingId || !onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${r.label}, ${amount} remaining, ${date}`}
      accessibilityState={{ disabled: !!openingId || !onOpen, busy: openingId === r.transactionId }}
      style={withPressed(styles.row)}
    >
      <View style={styles.icon}>
        <Feather name="corner-down-left" size={18} color={theme.colors.ink} />
      </View>
      <View style={styles.copy}>
        <Text style={styles.title}>{`${amount} refund pending`}</Text>
        <Text style={[styles.hint, overdue && styles.overdue]}>
          {openingId === r.transactionId
            ? 'Opening…'
            : `${r.label} · ${r.dueDate ? date + ' · ' : ''}excluded from balance`}
        </Text>
      </View>
      <Feather name="chevron-right" size={16} color={theme.colors.textMuted} />
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    body: { padding: 14, gap: 4 },
    // Inside Home's Upcoming card: the mark and text line up with the bills above.
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 8,
      paddingHorizontal: SCREEN.rowInset,
      minHeight: ROW_HEIGHT,
    },
    // As wide as a bill's mark, so the refund's text starts where the bill names do.
    icon: {
      width: SCREEN.mark,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: { flex: 1, minWidth: 100, gap: 2 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    hint: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 16, color: theme.colors.textSecondary },
    overdue: { color: theme.colors.expenseText },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: theme.typeSize.row,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
      flexShrink: 1,
    },
  })
);
