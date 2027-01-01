import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { usePrivacy } from '@/theme/PrivacyContext';
import { CategoryIcon } from '@/components/CategoryIcon';
import { ScaleButton } from '@/components/ScaleButton';
import { formatMoneyDisplay } from '@/lib/money';
import { accountTypeLabel, accountIcon, accountHue } from '@/lib/account';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { useAccent } from '@/theme/AccentContext';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { Section } from '@/components/Section';
import { useStacked } from '@/hooks/useStacked';
import type { Account } from '@/types';
import { themedStyles } from '@/theme/themedStyles';
import { HOME_MARK, homeRow } from './homeRow';

/** Accounts listed on Home; the rest are one tap away under "See all". */
const PREVIEW_ACCOUNTS = 8;
const IN_HAND_TYPES = new Set<Account['type']>(['bank', 'cash', 'wallet']);

/** The accounts in two columns, one at large text (everyday accounts first, then savings), each with its own currency and savings privacy. */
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
  const { accent } = useAccent();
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
          style={withPressed([homeRow.row, styles.list])}
          accessibilityRole="button"
          accessibilityLabel="Add an account"
        >
          <CategoryIcon name="plus" size={20} square={HOME_MARK} />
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
  return (
    <Section
      compact
      title="Your accounts"
      subtitle={inHandLine}
      onSeeAll={onOpenAccounts}
      actionLabel="See all"
    >
      <View style={[styles.list, !stacked && styles.grid]}>
        {preview.map((a, i) => (
          <View key={a.id} style={!stacked && [styles.cell, i % 2 === 1 && styles.cellRight]}>
            {i >= (stacked ? 1 : 2) && <View style={styles.rule} />}
            <AccountRow account={a} accent={accent} onOpen={onOpenAccount} />
          </View>
        ))}
        {/* Takes the next free cell. */}
        <View style={!stacked && [styles.cell, preview.length % 2 === 1 && styles.cellRight]}>
          {!stacked && preview.length >= 2 && <View style={styles.rule} />}
          <Pressable
            onPress={add}
            accessibilityRole="button"
            accessibilityLabel="Add an account"
            style={withPressed([homeRow.link, !stacked && styles.addCell])}
          >
            <Text style={homeRow.linkText}>+ Add account</Text>
          </Pressable>
        </View>
      </View>
    </Section>
  );
}

/** One account, memoised so a change in one redraws none of the others. */
const AccountRow = memo(function AccountRow({
  account: a,
  accent,
  onOpen,
}: {
  account: Account;
  accent: string;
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
      style={[homeRow.amount, styles.amount, isOwed && homeRow.bad]}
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
      style={homeRow.row}
    >
      <CategoryIcon
        name={accountIcon(a.type, a.investment)}
        color={accountHue(a.type, accent)}
        size={20}
        square={HOME_MARK}
      />
      <View style={homeRow.copy}>
        <Text style={homeRow.title} numberOfLines={2}>
          {a.name}
        </Text>
        <Text style={homeRow.sub}>{typeLabel}</Text>
        {balance}
      </View>
    </ScaleButton>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    list: { marginHorizontal: SCREEN.gutter },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    cell: { width: '50%', paddingRight: 12 },
    cellRight: {
      paddingRight: 0,
      paddingLeft: 12,
      borderLeftWidth: 1,
      borderLeftColor: theme.colors.borderSoft,
    },
    rule: { height: 1, backgroundColor: theme.colors.borderSoft },
    addCell: { minHeight: 64 },
    // The balance sits under the name, with the cell's width.
    amount: { maxWidth: '100%', textAlign: 'left', marginTop: 2 },
  })
);
