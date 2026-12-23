import { memo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ListCard } from '@/components/SummaryCard';
import { ScaleButton } from '@/components/ScaleButton';
import { SettingsRow } from '@/components/SettingsRow';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { dayMonth, dayMonthYear } from '@/lib/dateLabels';
import { daysBetween } from '@/lib/investment';
import { formatMaskableMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { monthlyEquivalent, type Upcoming } from '@/lib/portfolio';
import { PartTitle } from './PartTitle';
import type { Account } from '@/types';
import { themedStyles } from '@/theme/themedStyles';

/** How many rows show before the rest are asked for. */
const FIRST = 3;

/** The SIPs and maturing deposits ahead, by date, one line each. A line opens what it is about. */
export const ComingUp = memo(function ComingUp({
  items,
  accounts,
  today,
  monthly,
  masked,
  onAddSip,
  onOpen,
}: {
  items: Upcoming[];
  accounts: Account[];
  today: string;
  /** The active SIPs' monthly total, already worded; left out when there is none. */
  monthly?: string;
  masked: boolean;
  /** Left out when no holding can take a SIP. */
  onAddSip?: () => void;
  onOpen: (item: Upcoming) => void;
}) {
  const stacked = useStacked('late');
  const [showAll, setShowAll] = useState(false);
  if (items.length === 0) {
    if (!onAddSip) return null;
    return (
      <>
        <PartTitle title="Coming up" />
        <ListCard style={styles.card}>
          <SettingsRow
            icon="plus"
            round
            label="Add a SIP"
            sub="The same amount into an investment every month"
            onPress={onAddSip}
          />
        </ListCard>
      </>
    );
  }
  const shown = showAll ? items : items.slice(0, FIRST);
  const rows = shown.map((item, i) => {
    const paused = item.kind === 'sip' && !item.sip.active;
    const name = item.kind === 'sip' ? item.sip.holdingName : item.holding.name;
    const amount =
      item.kind === 'sip'
        ? formatMaskableMoney(item.sip.rule.amountMinor, {
            currency: accounts.find((a) => a.id === item.sip.rule.accountId)?.currency,
            masked,
          })
        : `≈${formatMaskableMoney(item.amountMinor, { currency: item.holding.account.currency, masked })}`;
    const what =
      item.kind === 'maturity'
        ? 'Matures'
        : paused
          ? 'Paused'
          : monthlyEquivalent(item.sip.rule) === item.sip.rule.amountMinor
            ? 'SIP'
            : cadence(item.sip.rule.frequency, item.sip.rule.intervalCount);
    const date = soonDate(item.date, today);
    return (
      <ScaleButton
        key={item.key}
        onPress={() => onOpen(item)}
        style={[styles.row, i > 0 && styles.divider, stacked && styles.rowStacked]}
        accessibilityRole="button"
        accessibilityLabel={
          item.kind === 'sip'
            ? `SIP into ${name}, ${amount}, ${paused ? 'paused' : `next ${date}`}, from ${item.sip.fromName}`
            : `${name} matures ${date}, ${amount}`
        }
      >
        <Text style={[styles.date, stacked && styles.dateStacked, paused && styles.paused]}>
          {paused ? 'Paused' : date}
        </Text>
        <View style={[styles.who, stacked && styles.whoStacked]}>
          <Text style={styles.name} numberOfLines={stacked ? undefined : 1}>
            {name}
          </Text>
          {!paused && <Text style={styles.what}>{what}</Text>}
        </View>
        <Text style={styles.amount}>{amount}</Text>
      </ScaleButton>
    );
  });
  return (
    <>
      <PartTitle title="Coming up" note={monthly ? `${monthly} a month in SIPs` : undefined}>
        {onAddSip && (
          <Pressable
            onPress={onAddSip}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={withPressed(styles.add)}
            accessibilityRole="button"
            accessibilityLabel="Add a SIP"
          >
            <Text style={styles.moreText}>Add a SIP</Text>
          </Pressable>
        )}
      </PartTitle>
      <ListCard style={styles.card}>
        {rows}
        {items.length > FIRST && (
          <Pressable
            onPress={() => setShowAll((now) => !now)}
            style={withPressed([styles.row, styles.divider, styles.more])}
            accessibilityRole="button"
          >
            <Text style={styles.moreText}>{showAll ? 'Show fewer' : `Show all ${items.length}`}</Text>
          </Pressable>
        )}
      </ListCard>
    </>
  );
});

/** A date within the year ahead needs no year; one further off (a long deposit) names it. */
const soonDate = (date: string, today: string) =>
  daysBetween(today, date) < 330 ? dayMonth(date) : dayMonthYear(date);

function cadence(frequency: string, every: number): string {
  if (every > 1) return 'SIP';
  return { daily: 'Daily', weekly: 'Weekly', yearly: 'Yearly' }[frequency] ?? 'SIP';
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { borderRadius: 14 },
    add: { minHeight: 22, justifyContent: 'center' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    rowStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 2 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.divider },
    date: {
      minWidth: 50,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.link,
      fontVariant: ['tabular-nums'],
    },
    dateStacked: { minWidth: 0 },
    paused: { color: theme.colors.warnInk },
    who: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
    whoStacked: { flex: 0, flexWrap: 'wrap' },
    name: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    what: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    more: { justifyContent: 'center' },
    moreText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
  })
);
