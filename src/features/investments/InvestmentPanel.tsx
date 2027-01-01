import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { screenStyles as h } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { SECTION_GAP, SECTION_TITLE } from '@/constants/textStyles';
import { withPressedTint } from '@/lib/pressed';
import { formatMaskableMoney } from '@/lib/money';
import { dayMonthMaybeYear } from '@/lib/dateLabels';
import { formatReturnPct, gainLabel, returnPct } from '@/lib/investment';
import { roundedMinor } from '@/lib/round';
import { FigureFacts } from '@/features/shared/FigureFacts';
import { useAccent } from '@/theme/AccentContext';
import type { Valuation } from '@/db/valuations';
import type { Account } from '@/types';
import { GainBadge, StalePill } from './GainPill';
import { themedStyles } from '@/theme/themedStyles';
import { ShowMoreButton } from '@/components/ShowMoreButton';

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
  const { accent } = useAccent();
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
      <FigureFacts
        style={styles.facts}
        facts={[
          { label: 'Invested', value: money(inv.investedMinor) },
          {
            label: 'Gain',
            value:
              gain == null
                ? '—'
                : masked
                  ? money(0)
                  : `${gain < 0 ? '−' : gain > 0 ? '+' : ''}${money(Math.abs(gain))}`,
            color: masked ? undefined : gainColor,
          },
          {
            label: 'Return',
            value: pct == null ? '—' : masked ? '••%' : formatReturnPct(pct),
            color: masked ? undefined : gainColor,
          },
        ]}
      />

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
          style={[styles.action, styles.actionWide]}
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

      <Text style={styles.label} accessibilityRole="header">
        Updates
      </Text>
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
        <View style={[h.card, h.cardInSheet]}>
          {valuations.slice(0, historyLimit).map((v, i) => {
            const date = dayMonthMaybeYear(v.date);
            return (
              <Pressable
                key={v.id}
                onPress={() => onEdit(v)}
                style={withPressedTint(accent, [h.row, i > 0 && h.divider])}
                accessibilityRole="button"
                accessibilityLabel={`Edit the value from ${date}`}
                accessibilityValue={{
                  text: `${money(v.valueMinor)}, ${gainLabel(v, { currency: account.currency, masked, moneyOnly: true })}`,
                }}
              >
                <View style={h.mid}>
                  <Text style={h.amount}>{money(v.valueMinor)}</Text>
                  <Text style={h.sub}>
                    {date} · invested {money(v.investedMinor)}
                  </Text>
                </View>
                <GainBadge
                  gainMinor={v.gainMinor}
                  investedMinor={v.investedMinor}
                  currency={account.currency}
                  moneyOnly
                />
                <Feather name="chevron-right" size={15} color={theme.colors.textMuted} />
              </Pressable>
            );
          })}
        </View>
      )}

      {valuations && valuations.length > historyLimit && (
        <ShowMoreButton
          count={Math.min(HISTORY_PAGE_SIZE, valuations.length - historyLimit)}
          onPress={() => setHistoryLimit((count) => count + HISTORY_PAGE_SIZE)}
        />
      )}
    </>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    label: { ...SECTION_TITLE, marginTop: SECTION_GAP.top, marginBottom: SECTION_GAP.bottom },
    facts: { marginTop: 8, marginBottom: 10 },
    contextRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    empty: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted, marginTop: 8 },
    sip: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      textAlign: 'center',
      color: theme.colors.textSecondary,
      marginTop: 6,
      flexShrink: 1,
    },
    actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 },
    // White, as they stand on the page and not on a tile.
    action: { flexGrow: 1, minHeight: 44, backgroundColor: theme.colors.surface },
    // Update value leads on a line of its own; the other two share the next.
    actionWide: { flexBasis: '100%' },
    older: { marginTop: 8 },
  })
);
