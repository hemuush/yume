import { ChangedGlow } from '@/components/ChangedGlow';
import { MovingRow } from '@/components/MovingRow';
import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { CategoryIcon } from '@/components/CategoryIcon';
import { GainPill } from '@/features/investments/GainPill';
import { theme } from '@/constants/theme';
import { cardUsage, cardUsageColor } from '@/lib/cardUsage';
import { accountHue, accountIcon } from '@/lib/account';
import { INVESTMENT_KIND_LABEL, investmentLabel } from '@/lib/investment';
import { formatMoneyDisplay } from '@/lib/money';
import { withPressedSurface } from '@/lib/pressed';
import { roundedMinor } from '@/lib/round';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useAccent } from '@/theme/AccentContext';
import { screenStyles as h, SCREEN } from '@/components/screenStyles';
import type { Account } from '@/types';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { GrowFill } from '@/components/GrowFill';

const ACCOUNT_TYPE_LABEL: Record<Account['type'], string> = {
  bank: 'Bank',
  cash: 'Cash',
  wallet: 'Wallet',
  savings: 'Savings',
  credit_card: 'Credit card',
};

const GAP = 8;

/**
 * The accounts as tiles, two to a row (one with large text or on a narrow screen): the type's icon beside the
 * account's name and type, with its balance under them. Accounts that hold something come first; the ones at
 * zero follow in quieter ink, so a long list never buries the ones that matter. An odd last account reads as
 * one row instead of a wide, half-empty tile (a card with a limit keeps its tile, for the usage bar).
 */
export function AccountTiles({
  accounts,
  archived = false,
  compact = false,
  onPress,
}: {
  accounts: Account[];
  /** Archived accounts: all quiet, and named so. */
  archived?: boolean;
  compact?: boolean;
  onPress: (account: Account) => void;
}) {
  const stacked = useStacked();
  const oneColumn = compact || stacked;
  // One wrapping list, not a row per pair: a tile keeps its identity when others come or go, so it can slide.
  return (
    <View style={styles.grid}>
      {accounts.map((account, i) => {
        const lone =
          !oneColumn && accounts.length % 2 === 1 && i === accounts.length - 1 && !cardUsage(account);
        return (
          <MovingRow key={account.id} style={[styles.cell, (oneColumn || lone) && styles.cellWide]}>
            <AccountTile
              account={account}
              compact={compact}
              lone={lone}
              archived={archived}
              onPress={onPress}
            />
          </MovingRow>
        );
      })}
    </View>
  );
}

/** Holding something first, empty ones after; each keeps its place among its own kind. */
export function tileOrder(accounts: Account[], hideAmounts = false): Account[] {
  const primary: Account[] = [];
  const empty: Account[] = [];
  for (const account of accounts) {
    const masked = hideAmounts && account.type === 'savings';
    const list = masked || roundedMinor(account.currentBalanceMinor) !== 0 ? primary : empty;
    list.push(account);
  }
  return [...primary, ...empty];
}

const AccountTile = memo(function AccountTile({
  account,
  archived,
  compact,
  lone,
  onPress,
}: {
  account: Account;
  archived: boolean;
  compact: boolean;
  /** The odd one at the end of the grid, laid out as a row. */
  lone: boolean;
  onPress: (account: Account) => void;
}) {
  const { accent } = useAccent();
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const inline = (compact || lone) && !stacked;
  const minor = roundedMinor(account.currentBalanceMinor);
  const masked = hideAmounts && account.type === 'savings';
  const quiet = archived || (!masked && minor === 0);
  // What the tile shows: an investment is its kind alone, which fits the head of a tile 150 dp wide (the full
  // "Investment · Mutual fund" was cut at 360 dp); a screen reader gets the full label.
  const kindFull = account.investment
    ? investmentLabel(account.investment)
    : ACCOUNT_TYPE_LABEL[account.type];
  const kind = account.investment
    ? account.investment.kind
      ? INVESTMENT_KIND_LABEL[account.investment.kind]
      : 'Investment'
    : kindFull;
  const usage = cardUsage(account);
  // The dots a hidden balance is drawn as say nothing out loud.
  const balance = masked ? 'Balance hidden' : formatMoneyDisplay(minor, account.currency);
  return (
    <Pressable
      onPress={() => onPress(account)}
      accessibilityRole="button"
      accessibilityLabel={`${account.name}, ${kindFull}${archived ? ', archived' : ''}, ${balance}${usage && !archived ? `, ${Math.round(usage.pct)}% of its limit used` : ''}`}
      accessibilityHint="Edit account"
      style={withPressedSurface(accent, theme.colors.surface, [
        styles.tile,
        compact && styles.compact,
        lone && styles.lone,
        inline && styles.inline,
      ])}
    >
      <ChangedGlow
        id={`account:${account.id}`}
        signature={`${account.currentBalanceMinor}|${account.name}`}
        createdAt={account.createdAt}
        radius={compact ? theme.radius.lg : theme.radius.xl}
      />
      <View style={[styles.head, inline && styles.inlineHead]}>
        <CategoryIcon
          name={accountIcon(account.type, account.investment)}
          color={quiet ? theme.colors.textMuted : accountHue(account.type, accent)}
          square={compact ? 28 : 30}
          size={17}
        />
        <View style={styles.caption}>
          <Text style={[styles.name, quiet && styles.quiet]} numberOfLines={2}>
            {account.name}
          </Text>
          <Text style={styles.kind} numberOfLines={1}>
            {kind}
            {archived ? ' · archived' : ''}
          </Text>
        </View>
      </View>
      <View style={[styles.foot, inline && styles.inlineFoot]}>
        <Amount
          minor={minor}
          currency={account.currency}
          sensitive={account.type === 'savings'}
          style={[
            styles.amount,
            quiet && styles.quiet,
            !quiet && !masked && account.currentBalanceMinor < 0 && h.expense,
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        />
        {account.investment && !archived && <GainPill account={account} moneyOnly />}
        {usage && !archived && <Text style={styles.usage}>{Math.round(usage.pct)}% used</Text>}
        {usage && !archived && !compact && (
          <View style={styles.usageTrack}>
            <GrowFill
              animKey={`card-usage:${account.id}`}
              pct={usage.pct}
              style={[styles.usageFill, { backgroundColor: cardUsageColor(usage) }]}
            />
          </View>
        )}
      </View>
    </Pressable>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    grid: { marginHorizontal: SCREEN.gutter, flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
    cell: { flexGrow: 1, flexBasis: '47%', minWidth: 0 },
    cellWide: { flexBasis: '100%' },
    tile: {
      flexGrow: 1,
      minWidth: 0,
      minHeight: 76,
      paddingVertical: 9,
      paddingHorizontal: 10,
      gap: 6,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    compact: { minHeight: 56, paddingVertical: 7, borderRadius: theme.radius.lg },
    lone: { minHeight: 56, paddingVertical: 7 },
    inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    inlineHead: { flex: 1, minWidth: 0, gap: 10 },
    caption: { flex: 1, minWidth: 0 },
    inlineFoot: { marginTop: 0, maxWidth: '48%', justifyContent: 'flex-end', columnGap: 8, rowGap: 2 },
    head: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    kind: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 17,
      color: theme.colors.textPrimary,
    },
    foot: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 6,
      rowGap: 3,
      marginTop: 'auto',
    },
    amount: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    usageTrack: {
      flexBasis: '100%',
      height: 6,
      borderRadius: 2,
      overflow: 'hidden',
      backgroundColor: theme.colors.surfaceAlt,
    },
    usageFill: { height: 6 },
    quiet: { color: theme.colors.textMuted },
    usage: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textMuted },
  })
);
