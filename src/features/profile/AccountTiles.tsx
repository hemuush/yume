import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { CategoryIcon } from '@/components/CategoryIcon';
import { GainPill } from '@/features/investments/GainPill';
import { theme } from '@/constants/theme';
import { cardUsage } from '@/lib/cardUsage';
import { accountBadgeColor, accountIcon } from '@/lib/account';
import { INVESTMENT_KIND_LABEL, investmentLabel } from '@/lib/investment';
import { formatMaskableMoney } from '@/lib/money';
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
 * The accounts as tiles, two to a row (one with large text or on a narrow screen): the type's icon and name of
 * the type, the account's name and its balance. Accounts that hold something come first; the ones at zero
 * follow in quieter ink, so a long list never buries the ones that matter.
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
  const columns = compact || stacked ? 1 : 2;
  const rows: Account[][] = [];
  for (let i = 0; i < accounts.length; i += columns) rows.push(accounts.slice(i, i + columns));
  return (
    <View style={styles.grid}>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((account) => (
            <AccountTile
              key={account.id}
              account={account}
              compact={compact}
              archived={archived}
              onPress={onPress}
            />
          ))}
        </View>
      ))}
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
  onPress,
}: {
  account: Account;
  archived: boolean;
  compact: boolean;
  onPress: (account: Account) => void;
}) {
  const { accent } = useAccent();
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const inline = compact && !stacked;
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
  const balance = formatMaskableMoney(minor, {
    currency: account.currency,
    masked,
  });
  return (
    <Pressable
      onPress={() => onPress(account)}
      accessibilityRole="button"
      accessibilityLabel={`${account.name}, ${kindFull}${archived ? ', archived' : ''}, ${balance}`}
      accessibilityHint="Edit account"
      style={withPressedSurface(accent, theme.colors.surface, [
        styles.tile,
        compact && styles.compact,
        inline && styles.inline,
      ])}
    >
      <View style={[styles.head, inline && styles.inlineHead]}>
        <CategoryIcon
          name={accountIcon(account.type, account.investment)}
          color={quiet ? theme.colors.textMuted : accountBadgeColor(account.type, accent)}
          square={compact ? 28 : 34}
          size={compact ? 17 : 19}
        />
        <View style={styles.caption}>
          {compact && (
            <Text style={[styles.name, quiet && styles.quiet]} numberOfLines={2}>
              {account.name}
            </Text>
          )}
          <Text style={styles.kind} numberOfLines={1}>
            {kind}
            {archived ? ' · archived' : ''}
          </Text>
        </View>
      </View>
      {!compact && (
        <Text style={[styles.name, quiet && styles.quiet]} numberOfLines={2}>
          {account.name}
        </Text>
      )}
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
        {usage && !archived && (
          <View style={!compact && styles.usageBlock}>
            {!compact && (
              <View style={styles.usageTrack}>
                <GrowFill animKey={`card-usage:${account.id}`} pct={usage.pct} style={styles.usageFill} />
              </View>
            )}
            <Text style={styles.usage}>{Math.round(usage.pct)}% of limit used</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    grid: { marginHorizontal: SCREEN.gutter, gap: GAP },
    row: { flexDirection: 'row', gap: GAP },
    tile: {
      flex: 1,
      minWidth: 0,
      minHeight: 92,
      paddingVertical: 8,
      paddingHorizontal: 12,
      gap: 3,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    compact: { minHeight: 56, paddingVertical: 7, borderRadius: 16 },
    inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    inlineHead: { flex: 1, minWidth: 0, gap: 10 },
    caption: { flex: 1, minWidth: 0 },
    inlineFoot: { marginTop: 0, maxWidth: '48%', justifyContent: 'flex-end', columnGap: 8, rowGap: 2 },
    head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    kind: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 18,
      color: theme.colors.textPrimary,
    },
    foot: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 6,
      marginTop: 'auto',
    },
    amount: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 18,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    usageBlock: { alignSelf: 'stretch', flexBasis: '100%', gap: 3 },
    usageTrack: { height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: theme.colors.surfaceAlt },
    usageFill: { height: 5, backgroundColor: theme.colors.coral },
    quiet: { color: theme.colors.textMuted },
    usage: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textMuted },
  })
);
