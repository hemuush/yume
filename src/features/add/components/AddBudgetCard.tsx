import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { BudgetProgress, listBudgetsForMonth } from '@/db/budgets';
import { getCachedCurrency } from '@/db/settings';
import { formatMoney, formatMoneyExact } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';
import type { Category } from '@/types';
import { GrowFill } from '@/components/GrowFill';
import { Appear } from '@/components/Appear';

interface Queued {
  type: string;
  categoryId: string | null;
  date: string;
  amountMinor: number;
  isRefund?: boolean;
}

/**
 * Under Add's categories: what this spend does to the category's budget for the entry's month (its own, else its
 * parent's). Entries queued on the list count too. Nothing is shown without a budget, or for another currency.
 */
export function AddBudgetCard({
  categoryId,
  parentId,
  categories,
  date,
  currency,
  amountMinor,
  refund,
  queued,
}: {
  categoryId: string;
  parentId: string | null;
  categories: Category[];
  date: string;
  currency: string | undefined;
  amountMinor: number;
  refund: boolean;
  queued: readonly Queued[];
}) {
  const { hideAmounts } = usePrivacy();
  const month = date.slice(0, 7);
  const [loaded, setLoaded] = useState<{ month: string; budgets: BudgetProgress[] }>();

  useEffect(() => {
    let cancelled = false;
    // A shortcut to the Budgets screen, not part of saving: it fails quietly.
    Promise.resolve(listBudgetsForMonth(month, hideAmounts))
      .then((budgets) => {
        if (!cancelled && budgets) setLoaded({ month, budgets });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [month, hideAmounts]);

  if (loaded?.month !== month || (currency && currency !== getCachedCurrency())) return null;
  const budgetOn = (id: string | null) => loaded.budgets.find((b) => b.budget.categoryId === id);
  const found = budgetOn(categoryId) ?? budgetOn(parentId);
  if (!found || found.effectiveLimitMinor <= 0) return null;

  // A budget on a parent covers its subcategories.
  const covered = new Set([found.budget.categoryId]);
  for (const c of categories) if (c.parentId === found.budget.categoryId) covered.add(c.id);
  const spent = queued.reduce(
    (sum, row) =>
      // Money back is queued as money in, but it still belongs to the category's budget.
      (row.type === 'expense' || row.isRefund) &&
      row.categoryId &&
      covered.has(row.categoryId) &&
      row.date.startsWith(month)
        ? sum + (row.isRefund ? -row.amountMinor : row.amountMinor)
        : sum,
    found.spentMinor
  );
  const entry = Math.max(0, amountMinor);
  const after = spent + (refund ? -entry : entry);
  const limit = found.effectiveLimitMinor;
  const left = limit - after;
  const share = (minor: number) => Math.min(1, Math.max(0, minor / limit));
  const before = share(refund ? after : spent);
  const added = refund ? 0 : share(after) - before;
  const title = `${found.categoryName} budget${entry > 0 ? ' after this' : ''}`;
  const leftText = `${formatMoney(Math.abs(left))} ${left < 0 ? 'over' : 'left'}`;

  return (
    <Appear style={styles.card}>
      <View
        accessible
        style={styles.body}
        accessibilityLabel={`${title}, ${leftText} of ${formatMoney(limit)}`}
      >
        <View style={styles.row}>
          <Text style={styles.title}>{title}</Text>
          <Text style={[styles.left, left < 0 && styles.over]}>{leftText}</Text>
        </View>
        <View style={styles.track}>
          {/* What this entry adds lies under what is already spent, so only its own part shows. */}
          <GrowFill
            animKey={`add-budget-after:${found.budget.id}`}
            pct={(before + added) * 100}
            style={styles.added}
          />
          <GrowFill animKey={`add-budget:${found.budget.id}`} pct={before * 100} style={styles.spent} />
        </View>
        <View style={styles.row}>
          <Text style={styles.note}>
            {`Spent ${formatMoney(spent)}`}
            {entry > 0 && (
              <Text
                style={[styles.entry, refund && styles.back]}
              >{` · ${refund ? 'back' : 'this'} ${formatMoneyExact(entry)}`}</Text>
            )}
          </Text>
          <Text style={styles.note}>{`of ${formatMoney(limit)}`}</Text>
        </View>
      </View>
    </Appear>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginTop: 12,
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
    },
    body: { gap: 7 },
    row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8 },
    title: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    left: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    over: { color: theme.colors.expenseText },
    track: {
      height: 9,
      borderRadius: 5,
      overflow: 'hidden',
      backgroundColor: theme.colors.surfaceAlt,
    },
    spent: { position: 'absolute', top: 0, height: 9, backgroundColor: theme.colors.primary },
    added: { position: 'absolute', top: 0, height: 9, backgroundColor: theme.colors.coral },
    note: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.home.secondaryText },
    entry: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText },
    back: { color: theme.colors.incomeText },
  })
);
