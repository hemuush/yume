import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { usePrivacy } from '@/theme/PrivacyContext';
import { AddButton } from '@/components/AddButton';
import { ScaleButton } from '@/components/ScaleButton';
import { formatMoneyDisplay } from '@/lib/money';
import { accountTypeLabel, accountIcon } from '@/lib/account';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { theme } from '@/constants/theme';
import { SCREEN, tile } from '@/components/screenStyles';
import { Section } from '@/components/Section';
import { useStacked } from '@/hooks/useStacked';
import type { Account } from '@/types';
import { themedStyles } from '@/theme/themedStyles';
import { HomeMark } from './HomeMark';
import { homeRow } from './homeRow';

/** Accounts listed on Home; the rest are one tap away under "See all". */
const PREVIEW_ACCOUNTS = 8;
const IN_HAND_TYPES = new Set<Account['type']>(['bank', 'cash', 'wallet']);

/**
 * The accounts as tiles, two to a row and one at large text (everyday accounts first, then savings), each with its own
 * currency and savings privacy.
 */
export function HomeAccounts({
  accounts,
  currency,
  onOpenAccounts,
  onOpenAccount,
  onAddAccount,
}: {
  accounts: Account[];
  /** The default currency: the heading's in-hand total counts only everyday accounts held in it. */
  currency?: string;
  onOpenAccounts: () => void;
  onOpenAccount: (account: Account) => void;
  onAddAccount: () => void;
}) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const add = () => {
    haptics.tap();
    onAddAccount();
  };
  if (accounts.length === 0) {
    return (
      <Section compact title="Your accounts">
        <Pressable
          onPress={add}
          style={withPressed([homeRow.row, accountStyles.first])}
          accessibilityRole="button"
          accessibilityLabel="Add an account"
        >
          <HomeMark name="plus" />
          <View style={homeRow.copy}>
            <Text style={homeRow.title}>Add your first account</Text>
            <Text style={homeRow.sub}>Start with a bank account, cash or a wallet.</Text>
          </View>
        </Pressable>
      </Section>
    );
  }
  // An account with nothing in it (under 50 paise either way) still has its row, after the ones that hold or owe
  // something, so a new account shows as soon as it is added. A masked account keeps its place whatever its balance.
  const isEmpty = (a: Account) =>
    !(hideAmounts && a.type === 'savings') && Math.abs(a.currentBalanceMinor) < 50;
  const savings = accounts.filter((a) => a.type === 'savings');
  const everyday = accounts.filter((a) => a.type !== 'savings');
  const ordered = [...everyday, ...savings];
  const preview = [...ordered.filter((a) => !isEmpty(a)), ...ordered.filter(isEmpty)].slice(
    0,
    PREVIEW_ACCOUNTS
  );
  // Money you can reach today: bank, cash and wallet balances in the default currency, an overdrawn one taken off.
  // Savings, investments and cards stay out, so the line never reveals a hidden savings figure.
  const inHand = accounts.filter(
    (a) => IN_HAND_TYPES.has(a.type) && !a.investment && a.currency === currency
  );
  const inHandLine =
    currency && inHand.some((a) => Math.abs(a.currentBalanceMinor) >= 50)
      ? `${formatMoneyDisplay(
          inHand.reduce((sum, a) => sum + a.currentBalanceMinor, 0),
          currency
        )} in everyday accounts`
      : undefined;
  const besideLast = !stacked && preview.length % 2 === 1;
  return (
    <Section
      compact
      title="Your accounts"
      subtitle={inHandLine}
      onSeeAll={onOpenAccounts}
      actionLabel="See all"
    >
      <View style={[accountStyles.list, stacked ? accountStyles.stack : accountStyles.grid]}>
        {preview.map((a, i) => (
          <View key={a.id} style={!stacked && [accountStyles.cell, i % 2 === 1 && accountStyles.cellRight]}>
            <AccountTile account={a} onOpen={onOpenAccount} />
          </View>
        ))}
        {/* Fills the gap an odd number leaves, or has a line of its own under full rows. */}
        {besideLast ? (
          <View style={[accountStyles.cell, accountStyles.cellRight]}>
            <ScaleButton
              onPress={add}
              accessibilityRole="button"
              accessibilityLabel="Add an account"
              style={accountStyles.addTile}
            >
              <Text style={homeRow.linkText}>+ Add account</Text>
            </ScaleButton>
          </View>
        ) : (
          <View style={accountStyles.addLine}>
            <AddButton label="+ Add account" accessibilityLabel="Add an account" onPress={add} />
          </View>
        )}
      </View>
    </Section>
  );
}

/** One account, memoised so a change in one redraws none of the others. */
const AccountTile = memo(function AccountTile({
  account: a,
  onOpen,
}: {
  account: Account;
  onOpen: (account: Account) => void;
}) {
  const { hideAmounts } = usePrivacy();
  // "Credit card", as the account's own sheet writes it.
  const typeLabel = accountTypeLabel(a).replace(/^./, (first) => first.toUpperCase());
  const sensitive = a.type === 'savings';
  const masked = hideAmounts && sensitive;
  const isOwed = a.currentBalanceMinor <= -50 && !masked;
  const balanceLabel = masked ? 'Balance hidden' : formatMoneyDisplay(a.currentBalanceMinor, a.currency);
  const balance = (
    <Amount
      minor={a.currentBalanceMinor}
      currency={a.currency}
      sensitive={sensitive}
      style={[homeRow.amount, accountStyles.amount, isOwed && homeRow.bad]}
    />
  );
  return (
    <ScaleButton
      onPress={() => {
        haptics.tap();
        onOpen(a);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${a.name}, ${typeLabel}, ${balanceLabel}. Open summary`}
      style={[homeRow.row, accountStyles.tile]}
    >
      <HomeMark name={accountIcon(a.type, a.investment)} />
      <View style={homeRow.copy}>
        {/* The badge says what kind of account it is; a screen reader is told in words. */}
        <Text style={accountStyles.name} numberOfLines={2}>
          {a.name}
        </Text>
        {balance}
      </View>
    </ScaleButton>
  );
});

export const accountStyles = themedStyles(() =>
  StyleSheet.create({
    list: { marginHorizontal: SCREEN.gutter },
    stack: { rowGap: 10 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
    // Half the width each, five of it the gap between the two.
    cell: { width: '50%', paddingRight: 5 },
    cellRight: { paddingRight: 0, paddingLeft: 5 },
    // Two tiles side by side stay as tall as each other, whatever a long name does to one.
    tile: { ...tile(), flexGrow: 1, paddingVertical: 12 },
    first: { ...tile(), marginHorizontal: SCREEN.gutter, paddingVertical: 10 },
    addTile: {
      flexGrow: 1,
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.primaryTint,
    },
    addLine: { width: '100%', alignItems: 'center' },
    name: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 17,
      color: theme.colors.textSecondary,
    },
    // The balance sits under the name, with the tile's width.
    amount: { maxWidth: '100%', textAlign: 'left', marginTop: 2, fontSize: 16, lineHeight: 21 },
  })
);
