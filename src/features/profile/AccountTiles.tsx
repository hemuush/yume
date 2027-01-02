import { ChangedGlow } from '@/components/ChangedGlow';
import { MovingRow } from '@/components/MovingRow';
import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { HomeMark } from '@/features/home/HomeMark';
import { accountStyles } from '@/features/home/HomeAccounts';
import { GainPill } from '@/features/investments/GainPill';
import { theme } from '@/constants/theme';
import { cardUsage, cardUsageColor, usageInk } from '@/lib/cardUsage';
import { accountIcon } from '@/lib/account';
import { INVESTMENT_KIND_LABEL, investmentLabel } from '@/lib/investment';
import { formatMoneyDisplay } from '@/lib/money';
import { withPressedTint } from '@/lib/pressed';
import { roundedMinor } from '@/lib/round';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useAccent } from '@/theme/AccentContext';
import { ROW_GAP, ROW_TEXT } from '@/components/rowMetrics';
import { screenStyles as h, SCREEN, tile } from '@/components/screenStyles';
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

/**
 * The accounts. As a list, one to a line on one tile: badge, name and type, balance at the right. As tiles, Home's: two
 * to a line (one with large text or on a narrow screen), with the balance under the name, beside the badge. Accounts that hold something come first; the ones at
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
    <View style={compact ? h.card : styles.grid}>
      {accounts.map((account, i) => {
        const lone =
          !oneColumn && accounts.length % 2 === 1 && i === accounts.length - 1 && !cardUsage(account);
        return (
          <MovingRow
            key={account.id}
            style={!compact && [styles.cell, (oneColumn || lone) && styles.cellWide]}
          >
            <AccountTile
              account={account}
              compact={compact}
              lone={lone}
              archived={archived}
              onPress={onPress}
            />
            {compact && i > 0 && <View style={h.rowRule} />}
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
  // A tile is Home's account tile: the badge, with the name over its balance beside it. The badge says what kind of
  // account it is, so only an investment adds its kind in words; a list row names every kind.
  const beside = !compact && !inline;
  const mark = (
    <HomeMark
      name={accountIcon(account.type, account.investment)}
      tone={account.type === 'savings' && !archived ? 'good' : 'plain'}
    />
  );
  const names = (
    <>
      <Text style={[beside ? accountStyles.name : styles.name, quiet && styles.quiet]} numberOfLines={2}>
        {account.name}
      </Text>
      {(compact || account.investment) && (
        <Text style={styles.kind} numberOfLines={1}>
          {kind}
          {archived ? ' · archived' : ''}
        </Text>
      )}
    </>
  );
  const foot = (
    <View
      style={[
        styles.foot,
        inline && styles.inlineFoot,
        compact && !inline && styles.footUnder,
        beside && styles.footBeside,
      ]}
    >
      <Amount
        minor={minor}
        currency={account.currency}
        sensitive={account.type === 'savings'}
        style={[
          styles.amount,
          beside && styles.amountBeside,
          quiet && styles.quiet,
          !quiet && !masked && account.currentBalanceMinor < 0 && h.expense,
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
      />
      {account.investment && !archived && <GainPill account={account} moneyOnly />}
      {usage && !archived && (
        <Text style={[styles.usage, { color: usageInk(usage) ?? theme.colors.textSecondary }]}>
          {Math.round(usage.pct)}% used
        </Text>
      )}
      {usage && !archived && !inline && (
        <View style={styles.usageTrack}>
          <GrowFill
            animKey={`card-usage:${account.id}`}
            pct={usage.pct}
            style={[styles.usageFill, { backgroundColor: cardUsageColor(usage) }]}
          />
        </View>
      )}
    </View>
  );
  return (
    <Pressable
      onPress={() => onPress(account)}
      accessibilityRole="button"
      accessibilityLabel={`${account.name}, ${kindFull}${archived ? ', archived' : ''}, ${balance}${usage && !archived ? `, ${Math.round(usage.pct)}% of its limit used` : ''}`}
      accessibilityHint="Edit account"
      style={withPressedTint(accent, [compact ? styles.row : styles.tile, inline && styles.inline])}
    >
      <ChangedGlow
        id={`account:${account.id}`}
        signature={`${account.currentBalanceMinor}|${account.name}`}
        createdAt={account.createdAt}
      />
      <View style={[styles.head, inline && styles.inlineHead]}>
        {mark}
        <View style={styles.caption}>
          {names}
          {beside && foot}
        </View>
      </View>
      {!beside && foot}
    </Pressable>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    grid: {
      marginHorizontal: SCREEN.gutter,
      flexDirection: 'row',
      flexWrap: 'wrap',
      columnGap: 8,
      rowGap: 8,
    },
    cell: { flexGrow: 1, flexBasis: '44%', minWidth: 0 },
    cellWide: { flexBasis: '100%' },
    tile: {
      ...tile(),
      borderRadius: theme.radius.lg,
      flexGrow: 1,
      justifyContent: 'center',
      minWidth: 0,
      minHeight: 52,
      paddingHorizontal: 10,
      paddingVertical: 8,
      gap: 6,
    },
    row: { minHeight: 52, paddingVertical: theme.space.row, gap: 6 },
    inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    inlineHead: { flex: 1, minWidth: 0 },
    caption: { flex: 1, minWidth: 0 },
    inlineFoot: { marginTop: 0, maxWidth: '50%', flexDirection: 'column', alignItems: 'flex-end', rowGap: 1 },
    head: { flexDirection: 'row', alignItems: 'center', columnGap: ROW_GAP },
    kind: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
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
    // A list row at large text: the balance goes under the name, in the name's own column.
    footUnder: { marginLeft: ROW_TEXT },
    footBeside: { marginTop: 2 },
    // Home's tile writes its balance a step quieter than a list row does.
    amountBeside: { fontFamily: theme.font.bodyMedium, fontSize: theme.typeSize.row, lineHeight: 20 },
    // What a tile is looked at for: its firmest line.
    amount: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      lineHeight: 22,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    usageTrack: {
      flexBasis: '100%',
      height: 6,
      borderRadius: 3,
      overflow: 'hidden',
      backgroundColor: theme.colors.track,
    },
    usageFill: { height: 6, borderRadius: 3 },
    quiet: { color: theme.colors.textMuted },
    usage: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
  })
);
