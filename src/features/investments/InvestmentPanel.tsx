import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { KickerDot } from '@/components/KickerDot';
import { theme } from '@/constants/theme';
import { EYEBROW } from '@/constants/textStyles';
import { withPressed } from '@/lib/pressed';
import { formatMaskableMoney } from '@/lib/money';
import { dayMonthMaybeYear } from '@/lib/dateLabels';
import { formatReturnPct, gainLabel, returnPct } from '@/lib/investment';
import { roundedMinor } from '@/lib/round';
import { useStacked } from '@/hooks/useStacked';
import type { Valuation } from '@/db/valuations';
import type { Account } from '@/types';
import { GainBadge, StalePill } from './GainPill';
import { themedStyles } from '@/theme/themedStyles';
import { flatSection } from '@/components/screenStyles';

export interface NextSip {
  amountMinor: number;
  date: string;
  fromName: string | undefined;
}

const HISTORY_PAGE_SIZE = 8;

/**
 * Value page of a tracked account's sheet: invested / gain / return, value updates (tap to correct),
 * next planned contribution, and the button that records what it is worth now.
 */
export function InvestmentPanel({
  account,
  valuations,
  nextSip,
  masked,
  onUpdate,
  onEdit,
  onWithdraw,
  onAddSip,
  onRetryHistory,
}: {
  account: Account;
  valuations: Valuation[] | null;
  nextSip: NextSip | null;
  masked: boolean;
  onUpdate: () => void;
  onEdit: (valuation: Valuation) => void;
  /** Take money out of this investment (Add, opened as a transfer back). */
  onWithdraw?: () => void;
  /** Set up a monthly SIP into it. */
  onAddSip?: () => void;
  onRetryHistory?: () => void;
}) {
  const [historyLimit, setHistoryLimit] = useState(HISTORY_PAGE_SIZE);
  const stacked = useStacked();
  const inv = account.investment;
  if (!inv) return null;
  const money = (minor: number) => formatMaskableMoney(minor, { currency: account.currency, masked });
  const pct = returnPct(inv);
  // By the figure shown: a few paise read as ₹0, so they take no sign or colour.
  const gain = inv.gainMinor == null ? null : roundedMinor(inv.gainMinor);
  const gainColor =
    gain == null || gain === 0
      ? theme.colors.textPrimary
      : gain > 0
        ? theme.colors.incomeText
        : theme.colors.expenseText;

  return (
    <>
      <View style={styles.trioCard}>
        <View style={[styles.trio, stacked && styles.trioStacked]}>
          <Stat label="Invested" value={money(inv.investedMinor)} />
          <Stat
            label="Gain"
            value={
              gain == null
                ? '—'
                : masked
                  ? money(0)
                  : `${gain < 0 ? '−' : gain > 0 ? '+' : ''}${money(Math.abs(gain))}`
            }
            color={masked ? undefined : gainColor}
            divider
          />
          <Stat
            label="Return"
            value={pct == null ? '—' : masked ? '••%' : formatReturnPct(pct)}
            color={masked ? undefined : gainColor}
            divider
          />
        </View>
      </View>

      <View style={styles.contextRow}>
        <StalePill account={account} />
        {nextSip && (
          <Text style={styles.sip}>
            Next SIP {money(nextSip.amountMinor)} · {dayMonthMaybeYear(nextSip.date)}
            {nextSip.fromName ? `, from ${nextSip.fromName}` : ''}
          </Text>
        )}
      </View>
      <View style={styles.actionRow}>
        <PrimaryButton
          compact
          title="Update value"
          variant="secondary"
          onPress={onUpdate}
          style={styles.action}
        />
        {onAddSip && (
          <PrimaryButton
            compact
            title="Add a SIP"
            variant="secondary"
            onPress={onAddSip}
            style={styles.action}
          />
        )}
        {onWithdraw && (
          <PrimaryButton
            compact
            title="Withdraw"
            variant="secondary"
            onPress={onWithdraw}
            style={styles.action}
          />
        )}
      </View>

      <View style={styles.labelRow}>
        <KickerDot color={theme.colors.link} />
        <Text style={styles.label}>Updates</Text>
      </View>
      {onRetryHistory ? (
        <>
          <Text style={styles.empty} accessibilityLiveRegion="polite">
            Couldn’t load value updates.
          </Text>
          <PrimaryButton
            compact
            title="Retry"
            variant="secondary"
            onPress={onRetryHistory}
            style={styles.older}
          />
        </>
      ) : valuations === null ? null : valuations.length === 0 ? (
        <Text style={styles.empty}>No updates yet. Add what it is worth now to see the gain.</Text>
      ) : (
        <View style={styles.card}>
          {valuations.slice(0, historyLimit).map((v, i) => {
            const plain = masked || roundedMinor(v.gainMinor) === 0;
            const down = v.gainMinor < 0;
            const date = dayMonthMaybeYear(v.date);
            return (
              <Pressable
                key={v.id}
                onPress={() => onEdit(v)}
                style={withPressed([styles.row, i > 0 && styles.divider])}
                accessibilityRole="button"
                accessibilityLabel={`Edit the value from ${date}`}
                accessibilityValue={{
                  text: `${money(v.valueMinor)}, ${gainLabel(v, { currency: account.currency, masked, moneyOnly: true })}`,
                }}
              >
                <View
                  style={[
                    styles.tile,
                    {
                      backgroundColor: plain
                        ? theme.colors.inkWash
                        : down
                          ? theme.colors.expenseTint
                          : theme.colors.incomeTint,
                    },
                  ]}
                >
                  <Feather
                    name={plain ? 'bar-chart-2' : down ? 'trending-down' : 'trending-up'}
                    size={16}
                    color={
                      plain
                        ? theme.colors.textSecondary
                        : down
                          ? theme.colors.expenseText
                          : theme.colors.incomeText
                    }
                  />
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.rowValue}>{money(v.valueMinor)}</Text>
                  <Text style={styles.rowMeta}>
                    {date} · invested {money(v.investedMinor)}
                  </Text>
                </View>
                <GainBadge
                  gainMinor={v.gainMinor}
                  investedMinor={v.investedMinor}
                  currency={account.currency}
                  moneyOnly
                />
              </Pressable>
            );
          })}
        </View>
      )}

      {valuations && valuations.length > historyLimit && (
        <PrimaryButton
          compact
          title="Show older updates"
          variant="secondary"
          onPress={() => setHistoryLimit((count) => count + HISTORY_PAGE_SIZE)}
          style={styles.older}
        />
      )}
    </>
  );
}

function Stat({
  label,
  value,
  color,
  divider,
}: {
  label: string;
  value: string;
  color?: string;
  divider?: boolean;
}) {
  const stacked = useStacked();
  return (
    <View style={[styles.stat, stacked && styles.statStacked, divider && !stacked && styles.statDivider]}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
    label: { ...EYEBROW, marginBottom: 0 },
    trioCard: { ...flatSection(), marginHorizontal: -4, overflow: 'hidden' },
    trio: { flexDirection: 'row' },
    trioStacked: { flexDirection: 'column', paddingVertical: 4 },
    // One under another a stat takes its own height, not a share of none.
    statStacked: { flex: 0, paddingVertical: 6 },
    stat: { flex: 1, paddingVertical: 10, paddingHorizontal: 12, gap: 4 },
    statDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.colors.borderSoft },
    statLabel: { ...EYEBROW, marginBottom: 0 },
    statValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    contextRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    card: { ...flatSection(), marginTop: 8, marginHorizontal: -4, overflow: 'hidden' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 48,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    tile: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    rowText: { flex: 1, minWidth: 0 },
    rowValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    rowMeta: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted, marginTop: 2 },
    empty: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted, marginTop: 8 },
    sip: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 6,
      flexShrink: 1,
    },
    actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 },
    action: { flexGrow: 1, minHeight: 44 },
    older: { marginTop: 8 },
  })
);
