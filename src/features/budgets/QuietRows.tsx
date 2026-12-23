import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { CategoryIcon } from '@/components/CategoryIcon';
import { ScaleButton } from '@/components/ScaleButton';
import { ListCard } from '@/components/SummaryCard';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import type { BudgetProgress } from '@/db/budgets';
import { dayMonth } from '@/lib/dateLabels';
import { formatMoney } from '@/lib/money';
import { categorySentence } from '@/lib/categoryLabel';
import { themedStyles } from '@/theme/themedStyles';
import type { ForecastBudget } from './budgetForecast';
import type { Unbudgeted } from './budgetHistory';

/** The category, or how many there are: the row has room for one name. */
const listed = (names: string[]) => (names.length === 1 ? names[0] : `${names.length} categories`);

/** What needs nothing done: bills whose budget is already paid in full, and spending that has no budget yet. */
export function QuietRows({
  paid,
  unbudgeted,
  onOpen,
  onMore,
  onAdd,
  addDisabled,
}: {
  paid: ForecastBudget[];
  unbudgeted: Unbudgeted | null;
  onOpen: (id: string) => void;
  onMore: (progress: BudgetProgress) => void;
  onAdd: (categoryId: string) => void;
  addDisabled?: boolean;
}) {
  if (paid.length === 0 && !unbudgeted) return null;
  return (
    <ListCard style={styles.card}>
      {paid.map(({ progress: b }, i) => (
        <Row
          key={b.budget.id}
          divided={i > 0}
          icon={<CategoryIcon name={b.categoryIcon} color={b.categoryColor} square={28} size={14} />}
          title={categorySentence(b.categoryName, b.parentName)}
          note={b.paidOn ? `Paid on ${dayMonth(b.paidOn)}` : 'Paid'}
          amount={formatMoney(b.spentMinor)}
          onPress={() => onOpen(b.budget.id)}
          onLongPress={() => onMore(b)}
        />
      ))}
      {unbudgeted && (
        <Row
          divided={paid.length > 0}
          icon={
            <View style={styles.plus}>
              <Feather name="plus" size={15} color={theme.colors.ink} />
            </View>
          }
          title="No budget yet"
          note={listed(unbudgeted.names)}
          amount={formatMoney(unbudgeted.totalMinor)}
          onPress={() => onAdd(unbudgeted.categoryId)}
          disabled={addDisabled}
        />
      )}
    </ListCard>
  );
}

function Row({
  icon,
  title,
  note,
  amount,
  divided,
  onPress,
  onLongPress,
  disabled,
}: {
  icon: ReactNode;
  title: string;
  note: string;
  amount: string;
  divided: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
}) {
  return (
    <ScaleButton
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      style={[styles.row, divided && styles.divided]}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${amount}, ${note}`}
    >
      {icon}
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.note} numberOfLines={1}>
        {note}
      </Text>
      <Text style={styles.amount}>{amount}</Text>
    </ScaleButton>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { marginTop: 8, paddingHorizontal: 10, borderRadius: 14 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 42, paddingVertical: 6 },
    divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    plus: {
      width: 28,
      height: 28,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.control,
    },
    title: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    note: {
      flex: 1,
      minWidth: 0,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 18,
      color: theme.colors.textSecondary,
    },
  })
);
