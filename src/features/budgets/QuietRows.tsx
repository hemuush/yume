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

/** "Health & Medical, Miscellaneous and 2 more" */
function listed(names: string[]): string {
  const more = names.length - 2;
  return more > 0 ? `${names.slice(0, 2).join(', ')} and ${more} more` : names.join(', ');
}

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
          icon={<CategoryIcon name={b.categoryIcon} color={b.categoryColor} square={32} size={16} round />}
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
              <Feather name="plus" size={16} color={theme.colors.ink} />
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
      <View style={styles.main}>
        <View style={styles.top}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.amount}>{amount}</Text>
        </View>
        <Text style={styles.note} numberOfLines={1}>
          {note}
        </Text>
      </View>
    </ScaleButton>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { marginTop: 12, paddingHorizontal: 14 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingVertical: 7 },
    divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    plus: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.control,
    },
    main: { flex: 1, minWidth: 0 },
    top: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8 },
    title: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    note: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 16, color: theme.colors.textSecondary },
  })
);
