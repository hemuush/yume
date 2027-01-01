import { memo, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { Amount } from '@/components/Amount';
import { Collapsible } from '@/components/Collapsible';
import { usePrivacy } from '@/theme/PrivacyContext';
import { CategoryIcon } from '@/components/CategoryIcon';
import { ScaleButton } from '@/components/ScaleButton';
import { formatMoneyDisplay } from '@/lib/money';
import { accountTypeLabel, accountIcon, accountHue } from '@/lib/account';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { useAccent } from '@/theme/AccentContext';
import { theme } from '@/constants/theme';
import { HOME_CARD } from '@/components/screenStyles';
import { Section } from '@/components/Section';
import { useStacked } from '@/hooks/useStacked';
import type { Account } from '@/types';
import { themedStyles } from '@/theme/themedStyles';
import { HOME_MARK, homeRow } from './homeRow';

/** Accounts listed on Home; the rest are one tap away under "See all". */
const PREVIEW_ACCOUNTS = 8;
/** Rows shown before the rest fold. A list of four shows whole: folding would hide one row to draw another. */
const SHOWN_ACCOUNTS = 3;
/** About the height of one account row and its line. */
const ROW_ESTIMATE = 53;
/** What the folded line calls the accounts it holds. */
const TYPE_WORD: Record<Account['type'], string> = {
  bank: 'Bank',
  cash: 'Cash',
  wallet: 'Wallet',
  credit_card: 'Card',
  savings: 'Savings',
};
const IN_HAND_TYPES = new Set<Account['type']>(['bank', 'cash', 'wallet']);

/** The accounts as rows (everyday accounts first, then savings), each with its own currency and savings privacy. */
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
  const [open, setOpen] = useState(false);
  const [warm, setWarm] = useState(false);
  const add = () => {
    haptics.tap();
    onAddAccount();
  };
  if (accounts.length === 0) {
    return (
      <Section compact card title="Your accounts">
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
  const folds = preview.length > SHOWN_ACCOUNTS + 1;
  const shown = folds ? preview.slice(0, SHOWN_ACCOUNTS) : preview;
  const rest = folds ? preview.slice(SHOWN_ACCOUNTS) : [];
  const restWords = [...new Set(rest.map((a) => TYPE_WORD[a.type]))].join(', ');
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
      card
      title="Your accounts"
      subtitle={inHandLine}
      onSeeAll={onOpenAccounts}
      actionLabel="See all"
    >
      <View style={styles.list}>
        {shown.map((a, i) => (
          <View key={a.id}>
            {i > 0 && <View style={homeRow.divider} />}
            <AccountRow account={a} accent={accent} onOpen={onOpenAccount} />
          </View>
        ))}
        <Collapsible open={open && rest.length > 0} warm={warm} estimate={rest.length * ROW_ESTIMATE}>
          {() =>
            rest.map((a) => (
              <View key={a.id}>
                <View style={homeRow.divider} />
                <AccountRow account={a} accent={accent} onOpen={onOpenAccount} />
              </View>
            ))
          }
        </Collapsible>
        <View style={rest.length > 0 && styles.pair}>
          {rest.length > 0 && (
            <Pressable
              onPressIn={() => setWarm(true)}
              onPress={() => {
                haptics.tap();
                setOpen((was) => !was);
              }}
              accessibilityRole="button"
              accessibilityLabel={open ? 'Show fewer accounts' : `${rest.length} more accounts. Show them`}
              accessibilityState={{ expanded: open }}
              style={withPressed([homeRow.link, styles.fold])}
            >
              <Text style={homeRow.linkText} numberOfLines={1}>
                {open ? 'Show less' : `+${rest.length} · ${restWords}`}
              </Text>
              <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.link} />
            </Pressable>
          )}
          <Pressable
            onPress={add}
            accessibilityRole="button"
            accessibilityLabel="Add an account"
            style={withPressed([homeRow.link, rest.length > 0 && styles.paired])}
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
  const stacked = useStacked();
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
      style={[homeRow.amount, stacked && styles.amountStacked, isOwed && homeRow.bad]}
      numberOfLines={stacked ? undefined : 1}
      adjustsFontSizeToFit={!stacked}
      minimumFontScale={0.7}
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
        <Text style={homeRow.title} numberOfLines={stacked ? 2 : 1}>
          {a.name}
        </Text>
        <Text style={homeRow.sub}>{typeLabel}</Text>
        {stacked && balance}
      </View>
      {!stacked && balance}
    </ScaleButton>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    list: { marginHorizontal: HOME_CARD.pad },
    // "+4" and Add account on one line; large text lets Add drop below.
    pair: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
    fold: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 8 },
    paired: { paddingLeft: 0 },
    // Large text: the balance goes under the name and has the row's width.
    amountStacked: { maxWidth: '100%', textAlign: 'left' },
  })
);
