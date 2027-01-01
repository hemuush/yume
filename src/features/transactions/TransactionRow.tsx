import { View, Pressable, Animated, StyleSheet } from 'react-native';
import { keepTogether } from '@/lib/keepTogether';
import { Text } from '@/components/Text';
import { Category, Transaction } from '@/types';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Amount } from '@/components/Amount';
import { ROW_ICON, ROW_TEXT } from '@/components/rowMetrics';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { styles } from './transactions.styles';
import { screenStyles as h } from '@/components/screenStyles';
import { formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useAccent } from '@/theme/AccentContext';
import { dayMonthYear, shortMonth } from '@/lib/dateLabels';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';

const AnimatedRowPressable = Animated.createAnimatedComponent(Pressable);

/** Note-first entry row; category details opt into date badges and retain subcategory context. */
export function TransactionRow({
  tx,
  cat,
  accountName,
  categoryName,
  divider,
  onPress,
  contextCategoryId,
  currency,
}: {
  tx: Transaction;
  cat: Category | undefined;
  accountName: (id: string) => string;
  categoryName: (id: string | null) => string;
  divider: boolean;
  onPress: () => void;
  /** Category details already name the parent: use a date badge and note-first title. */
  contextCategoryId?: string;
  currency?: string;
}) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const title = tx.note?.trim() || categoryName(tx.categoryId);
  const { secondary } = useAccent();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.98);
  const isTransfer = tx.type === 'transfer';
  // Read aloud as one line, with the amount masked exactly as it is on screen.
  const spokenAmount = formatMaskableMoney(tx.amountMinor, {
    masked: hideAmounts && !!cat?.isSensitive,
    currency,
    exact: true,
  });
  const spoken = [
    isTransfer
      ? `Transfer, ${accountName(tx.accountId)} to ${accountName(tx.toAccountId!)}`
      : categoryName(tx.categoryId),
    tx.isRefund ? 'refund' : null,
    tx.type === 'expense'
      ? `spent ${spokenAmount}`
      : tx.type === 'income'
        ? `received ${spokenAmount}`
        : spokenAmount,
    isTransfer ? null : accountName(tx.accountId),
    tx.note || null,
    contextCategoryId ? dayMonthYear(tx.date) : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <AnimatedRowPressable
      style={[h.row, stacked && local.stacked, animatedStyle]}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
    >
      {divider && <View style={h.rowRule} />}
      {contextCategoryId ? (
        <View
          style={local.dateBadge}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text style={local.dateDay}>{Number(tx.date.slice(8, 10))}</Text>
          <Text style={local.dateMonth}>{shortMonth(tx.date)}</Text>
        </View>
      ) : (
        <CategoryIcon
          name={isTransfer ? 'swap-horizontal' : (cat?.icon ?? 'tag')}
          color={isTransfer ? secondary : (cat?.color ?? theme.colors.textMuted)}
        />
      )}
      <View style={[h.mid, stacked && local.wideMid]}>
        <Text style={h.title} numberOfLines={2}>
          {isTransfer
            ? keepTogether(`${accountName(tx.accountId)} → ${accountName(tx.toAccountId!)}`)
            : title}
        </Text>
        <Text style={h.sub} numberOfLines={1}>
          {tx.isRefund && <Text style={styles.rowRefund}>Refund · </Text>}
          {contextCategoryId && tx.note?.trim() && tx.categoryId !== contextCategoryId
            ? `${categoryName(tx.categoryId)} · `
            : ''}
          {isTransfer ? 'Own accounts' : accountName(tx.accountId)}
          {tx.splitTotalMinor
            ? ` · Part of a ${formatMaskableMoney(tx.splitTotalMinor, { currency, masked: hideAmounts && !!cat?.isSensitive, exact: true })} split`
            : ''}
        </Text>
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[
          h.amount,
          { maxWidth: '100%', flexShrink: 1 },
          stacked && local.amountUnder,
          tx.type === 'income' && h.income,
        ]}
      >
        {tx.type === 'expense' ? '−' : tx.type === 'income' ? '+' : ''}
        <Amount minor={tx.amountMinor} currency={currency} sensitive={cat?.isSensitive} exact />
      </Text>
    </AnimatedRowPressable>
  );
}

const local = themedStyles(() =>
  StyleSheet.create({
    stacked: { flexWrap: 'wrap', rowGap: 6 },
    wideMid: { flexGrow: 1, flexBasis: '65%' },
    // Under the name, in the name's own column.
    amountUnder: { marginLeft: ROW_TEXT },
    dateBadge: {
      minWidth: ROW_ICON,
      minHeight: 40,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dateDay: {
      fontFamily: theme.font.bodyMedium,
      fontVariant: ['tabular-nums'],
      fontSize: 15,
      lineHeight: 19,
      color: theme.colors.textPrimary,
    },
    dateMonth: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 14,
      color: theme.colors.textSecondary,
    },
  })
);
