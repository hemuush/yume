import { Appear } from '@/components/Appear';
import { getCachedCurrency } from '@/db/settings';
import { stagedTotals } from '@/features/add/saveEntry';
import type { Account, Category } from '@/types';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { formatMaskableMoney } from '@/lib/money';
import { CategoryIcon } from '@/components/CategoryIcon';
import { MovingRow } from '@/components/MovingRow';
import { styles } from '@/features/add/add.styles';
import { Staged, dateChipLabel } from '@/features/add/addEntry';
import { withPressedTint } from '@/lib/pressed';
import { inParent } from '@/lib/categoryLabel';
import { useAccent } from '@/theme/AccentContext';
import { useStacked } from '@/hooks/useStacked';
import { usePrivacy } from '@/theme/PrivacyContext';
import { isSavingsEntry } from '@/lib/privateSummary';
import { savingsAccountIdsOf } from '@/lib/account';

/** Entries added with "Add to list", waiting for Save, each removable. */
export function StagedList({
  rows,
  accounts,
  categories,
  onRemove,
}: {
  rows: Staged[];
  accounts: Account[];
  categories: Category[];
  onRemove: (id: string) => void;
}) {
  const { accent, secondary } = useAccent();
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const byCategory = new Map(categories.map((category) => [category.id, category]));
  const savingsIds = savingsAccountIdsOf(accounts);
  const masked = (row: Staged) =>
    hideAmounts &&
    (row.kind === 'transaction'
      ? isSavingsEntry(row, byCategory, savingsIds)
      : !!row.accountId && savingsIds.has(row.accountId));
  const accountCurrencies = new Map(accounts.map((account) => [account.id, account.currency]));
  const currencyOf = (row: Staged) =>
    (row.accountId && accountCurrencies.get(row.accountId)) || getCachedCurrency();
  const groups = new Map<string, Staged[]>();
  for (const row of rows) {
    const currency = currencyOf(row);
    const group = groups.get(currency);
    if (group) group.push(row);
    else groups.set(currency, [row]);
  }
  return (
    <Appear style={styles.staged}>
      <View style={styles.stagedHeadRow}>
        <Text style={styles.stagedHead}>{rows.length} ready to save</Text>
        <View>
          {Array.from(groups, ([currency, group]) => {
            const { income, expense } = stagedTotals(group);
            const netMinor = income - expense;
            const privateTotal = group.some(masked);
            return (
              <Text key={currency} style={styles.stagedHeadTotal}>
                {!privateTotal && (netMinor > 0 ? '+' : netMinor < 0 ? '−' : '')}
                {formatMaskableMoney(Math.abs(netMinor), { currency, masked: privateTotal, exact: true })}
              </Text>
            );
          })}
        </View>
      </View>
      <View style={styles.stagedRows}>
        {rows.map((r, i) => {
          const incomeLike = r.kind === 'transaction' ? r.type === 'income' : r.sign === -1;
          const expenseLike = r.kind === 'transaction' ? r.type === 'expense' : r.sign === 1;
          return (
            <MovingRow key={r.id} style={styles.stagedRow}>
              {i > 0 && <View style={styles.stagedRule} />}
              <CategoryIcon
                name={r.kind === 'transaction' ? r.categoryIcon : 'account-multiple'}
                color={r.kind === 'friend' || r.type === 'transfer' ? secondary : r.categoryColor}
              />
              <View style={styles.stagedMid}>
                <Text style={styles.stagedLabel} numberOfLines={stacked ? undefined : 1}>
                  {r.kind === 'transaction'
                    ? r.label
                    : `${r.personName} ${r.sign === 1 ? 'owes more' : 'repaid'}`}
                  {!!r.note && <Text style={styles.stagedNote}> · {r.note}</Text>}
                </Text>
                <Text style={styles.stagedSub}>
                  {r.kind === 'transaction' && r.parentName ? `${inParent(r.parentName)} · ` : ''}
                  {dateChipLabel(r.date)}
                  {r.kind === 'friend' ? ` · ${r.accountName ?? 'balance only'}` : ''}
                </Text>
              </View>
              <Text style={[styles.stagedValue, incomeLike && styles.income]}>
                {incomeLike ? '+' : expenseLike ? '−' : ''}
                {formatMaskableMoney(r.amountMinor, {
                  currency: currencyOf(r),
                  masked: masked(r),
                  exact: true,
                })}
              </Text>
              <Pressable
                onPress={() => onRemove(r.id)}
                hitSlop={4}
                style={withPressedTint(accent, styles.removeBtn)}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${r.kind === 'transaction' ? r.label : r.personName} from the list`}
              >
                <Feather name="x" size={16} color={theme.colors.textSecondary} />
              </Pressable>
            </MovingRow>
          );
        })}
      </View>
    </Appear>
  );
}
