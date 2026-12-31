import { investLines, type InvestRole } from '@/lib/investment';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { Category, Transaction } from '@/types';
import { JustAddedGlow } from '@/components/JustAddedGlow';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Amount } from '@/components/Amount';
import { dayLabel } from '@/lib/dateLabels';
import { categoryPath, joinSub } from '@/lib/categoryLabel';
import { screenStyles as h, SCREEN } from '@/components/screenStyles';
import { useAccent } from '@/theme/AccentContext';
import { useStacked } from '@/hooks/useStacked';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import { HOME_MARK } from './homeRow';

/**
 * One recent-activity row: merchant/note leads, "category · account · day" beneath, amount right.
 * The day is "Today", "Yesterday" or a short date, never a time.
 */
export function RecentTransactionRow({
  tx,
  category,
  parentName,
  accountName,
  toAccountName,
  divider,
  savingsTransfer = false,
  investRole = null,
  omitCategory = false,
  dense = false,
  currency,
  onPress,
}: {
  tx: Transaction;
  category: Category | undefined;
  /** The category's parent when it is a subcategory, so same-named subcategories can be told apart. */
  parentName?: string;
  accountName: string | undefined;
  toAccountName: string | undefined;
  divider: boolean;
  /** A transfer into or out of a savings account — masked with "hide savings & investment amounts". */
  savingsTransfer?: boolean;
  /** A transfer into, out of or between investments: worded as Invested, Withdrawn or Moved. */
  investRole?: InvestRole | null;
  /** Under one category's own screen the category is already known, so the sub line leaves it out. */
  omitCategory?: boolean;
  /** A tighter row for sheets: a smaller mark and line, less padding. */
  dense?: boolean;
  currency?: string;
  /** Makes the row a button that opens the entry. */
  onPress?: () => void;
}) {
  const { secondary } = useAccent();
  const stacked = useStacked();
  const isTransfer = tx.type === 'transfer';
  const note = tx.note?.trim();
  const invest = investRole
    ? investLines(tx, investRole, (id) =>
        id === tx.accountId ? (accountName ?? '—') : (toAccountName ?? '—')
      )
    : null;
  const title = invest ? invest.title : isTransfer ? 'Transfer' : note || category?.name || tx.type;
  // The category goes under a note ("Lunch" / "Food & Dining › Zomato · SBI");
  // A subcategory without a label shows its parent alongside the account.
  const sub = invest
    ? joinSub([invest.sub, dayLabel(tx.date)])
    : isTransfer
      ? joinSub([`${accountName ?? '—'} → ${toAccountName ?? '—'}`, dayLabel(tx.date)])
      : joinSub([
          !omitCategory && (note ? category && categoryPath(category.name, parentName) : parentName),
          accountName,
          dayLabel(tx.date),
        ]);

  const rowStyle = [styles.row, dense && styles.denseRow, stacked && styles.stackedRow];
  const content = (
    <>
      <JustAddedGlow ids={[tx.id]} surface="home" />
      {divider && <View style={[h.rowRule, styles.rule]} />}
      <View style={styles.lead}>
        <CategoryIcon
          name={
            investRole === 'invest'
              ? 'trending-up'
              : investRole === 'withdraw'
                ? 'trending-down'
                : isTransfer
                  ? 'swap-horizontal'
                  : (category?.icon ?? 'tag')
          }
          color={isTransfer ? secondary : (category?.color ?? theme.colors.textMuted)}
          square={HOME_MARK}
          size={dense ? 18 : 20}
        />
      </View>
      <View style={[styles.mid, stacked && styles.stackedMid]}>
        <Text style={[styles.title, dense && styles.denseTitle]}>{title}</Text>
        <Text style={[styles.sub, dense && styles.denseSub]}>
          {tx.isRefund && <Text style={styles.refund}>Refund · </Text>}
          {sub}
        </Text>
      </View>
      {/* Spending reads in ink with its minus; only money in is coloured (green). */}
      <Text style={[styles.amount, dense && styles.denseAmount, tx.type === 'income' && styles.income]}>
        {tx.type === 'expense' ? '−' : tx.type === 'income' ? '+' : ''}
        <Amount
          minor={tx.amountMinor}
          sensitive={category?.isSensitive || savingsTransfer}
          currency={currency}
          exact
        />
      </Text>
    </>
  );
  if (!onPress) return <View style={rowStyle}>{content}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={withPressed(rowStyle)}>
      {content}
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 10,
      minHeight: SCREEN.rowMinHeight,
    },
    denseRow: { minHeight: 48, paddingVertical: 8 },
    denseTitle: { fontFamily: theme.font.bodyMedium, fontSize: 15 },
    denseSub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, marginTop: 1 },
    denseAmount: { fontFamily: theme.font.bodyMedium, fontSize: 15 },
    lead: { width: HOME_MARK, alignItems: 'center', justifyContent: 'center' },
    stackedRow: { flexWrap: 'wrap', rowGap: 6 },
    stackedMid: { flexGrow: 1, flexBasis: '70%' },
    // Past the 24 icon and its gap (12, tightened to 10).
    rule: { left: HOME_MARK + 10 },
    mid: h.mid,
    title: h.title,
    sub: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 18,
      color: theme.colors.textMuted,
      marginTop: 2,
    },
    amount: {
      ...h.amount,
    },
    income: { color: theme.colors.incomeText },
    refund: { fontFamily: theme.font.bodyBold, color: theme.colors.incomeText },
  })
);
