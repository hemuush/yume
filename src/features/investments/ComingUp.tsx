import { memo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ListCard } from '@/components/SummaryCard';
import { ScaleButton } from '@/components/ScaleButton';
import { SCREEN } from '@/components/screenStyles';
import { Section } from '@/components/Section';
import { SettingsRow } from '@/components/SettingsRow';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { dayMonth, dayMonthYear } from '@/lib/dateLabels';
import { daysBetween } from '@/lib/investment';
import { formatMaskableMoney } from '@/lib/money';
import { monthlyEquivalent, type Upcoming } from '@/lib/portfolio';
import type { Account } from '@/types';
import { themedStyles } from '@/theme/themedStyles';

/** How many tiles share the width; more than these scroll sideways. */
const FIT = 3;

/** The SIPs and maturing deposits ahead, by date, one tile each. A tile opens what it is about. */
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
  const stacked = useStacked();
  if (items.length === 0) {
    if (!onAddSip) return null;
    return (
      <Section compact title="Coming up">
        <ListCard>
          <SettingsRow
            icon="plus"
            round
            label="Add a SIP"
            sub="The same amount into an investment every month"
            onPress={onAddSip}
          />
        </ListCard>
      </Section>
    );
  }
  const scrolls = !stacked && items.length > FIT;
  const tiles = items.map((item) => {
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
        style={[styles.tile, scrolls ? styles.tileFixed : stacked ? styles.tileFull : styles.tileShare]}
        accessibilityRole="button"
        accessibilityLabel={
          item.kind === 'sip'
            ? `SIP into ${name}, ${amount}, ${paused ? 'paused' : `next ${date}`}, from ${item.sip.fromName}`
            : `${name} matures ${date}, ${amount}`
        }
      >
        <View style={styles.top}>
          <Text style={styles.date}>{paused ? '' : date}</Text>
          <Text style={[styles.what, paused && styles.paused]}>{what}</Text>
        </View>
        <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit>
          {amount}
        </Text>
        <Text style={styles.name} numberOfLines={stacked ? undefined : 1}>
          {name}
        </Text>
      </ScaleButton>
    );
  });
  return (
    <Section
      compact
      title="Coming up"
      subtitle={monthly ? `${monthly} a month in SIPs` : undefined}
      onSeeAll={onAddSip}
      actionLabel="Add a SIP"
    >
      {scrolls ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          {tiles}
        </ScrollView>
      ) : (
        <View style={[styles.row, stacked && styles.column]}>{tiles}</View>
      )}
    </Section>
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
    row: { flexDirection: 'row', gap: 8, marginHorizontal: SCREEN.gutter },
    column: { flexDirection: 'column' },
    tileFull: { flex: 0 },
    scroll: { gap: 8, paddingHorizontal: SCREEN.gutter },
    tile: {
      minWidth: 0,
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 13,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.surface,
    },
    tileShare: { flex: 1 },
    tileFixed: { width: 128 },
    top: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 6 },
    date: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textSecondary },
    what: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    paused: { color: theme.colors.warnInk },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    name: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
  })
);
