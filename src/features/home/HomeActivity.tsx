import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { Section } from '@/components/Section';
import { SCREEN, tile } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { investRole } from '@/lib/investment';
import { privateComparison } from '@/lib/privateSummary';
import { roundedMinor } from '@/lib/round';
import { withPressed } from '@/lib/pressed';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';
import type { Account, Category, Transaction } from '@/types';
import { RecentTransactionRow } from './RecentTransactionRow';
import { WeekLine } from './WeekLine';
import type { ActivityPeek } from './homeActivity';

type AccountLabel = Pick<Account, 'id' | 'name' | 'currency'>;

/**
 * Home's Activity: how this week's spending compares with last week's, the week as one smooth line, and the latest
 * entries. The top opens Activity; an entry opens its own detail.
 */
export function HomeActivity({
  peek,
  categoriesById,
  accountsById,
  investmentIds,
  onSeeAll,
  onOpenEntry,
}: {
  peek: ActivityPeek;
  categoriesById: ReadonlyMap<string, Category>;
  accountsById: ReadonlyMap<string, AccountLabel>;
  investmentIds: ReadonlySet<string>;
  onSeeAll: () => void;
  onOpenEntry: (entry: Transaction) => void;
}) {
  const { hideAmounts } = usePrivacy();
  const comparison = privateComparison(peek.comparison, hideAmounts);
  const spent = roundedMinor(comparison.current.expenseMinor);
  const change =
    comparison.expenseChangePct == null ? 0 : spent - roundedMinor(comparison.previous.expenseMinor);
  const more = change > 0;
  const summary =
    change === 0
      ? `${formatMoney(spent)} spent this week`
      : `${formatMoney(Math.abs(change))} ${more ? 'more' : 'less'} than ${peek.compareLabel}`;
  return (
    <Section compact title="Activity" onSeeAll={onSeeAll} actionLabel="See all">
      <View style={styles.tile}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${summary}. Open Activity`}
          onPress={onSeeAll}
          style={withPressed(styles.week)}
        >
          {change === 0 ? (
            <Text style={styles.summary}>{summary}</Text>
          ) : (
            <Text style={styles.summary}>
              <Text
                style={[styles.change, { color: more ? theme.colors.expenseText : theme.colors.incomeText }]}
              >
                {`${formatMoney(Math.abs(change))} ${more ? 'more' : 'less'}`}
              </Text>
              {` than ${peek.compareLabel}`}
            </Text>
          )}
          <WeekLine days={peek.days} hideAmounts={hideAmounts} />
        </Pressable>
        {peek.entries.map((entry) => {
          const category = entry.categoryId ? categoriesById.get(entry.categoryId) : undefined;
          const parent = category?.parentId ? categoriesById.get(category.parentId) : undefined;
          const from = accountsById.get(entry.accountId);
          const to = entry.toAccountId ? accountsById.get(entry.toAccountId) : undefined;
          return (
            <View key={entry.id} style={styles.entry}>
              <RecentTransactionRow
                dense
                divider={false}
                tx={entry}
                category={category}
                parentName={parent?.name}
                accountName={from?.name}
                toAccountName={to?.name}
                currency={from?.currency}
                investRole={investRole(entry, investmentIds)}
                onPress={() => onOpenEntry(entry)}
              />
            </View>
          );
        })}
      </View>
    </Section>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    tile: { ...tile(), borderRadius: theme.radius.xl2, marginHorizontal: SCREEN.gutter },
    week: { paddingTop: 8, paddingBottom: 10 },
    summary: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
    },
    change: { fontFamily: theme.font.bodyBold },
    entry: { borderTopWidth: 1, borderTopColor: theme.colors.borderSoft },
  })
);
