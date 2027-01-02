import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { Section } from '@/components/Section';
import { Capsule } from '@/components/Capsule';
import { SCREEN, tile } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { investRole } from '@/lib/investment';
import { parseLocalIsoDate } from '@/lib/date';
import { privateComparison } from '@/lib/privateSummary';
import { roundedMinor } from '@/lib/round';
import { withPressed } from '@/lib/pressed';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';
import type { Account, Category, Transaction } from '@/types';
import { RecentTransactionRow } from './RecentTransactionRow';
import type { ActivityPeek } from './homeActivity';

const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** A day's capsule. */
const TRACK = 40;
/** How full a day with spending is drawn while amounts are hidden, as on Activity. */
const HIDDEN_SHARE = 0.25;

type AccountLabel = Pick<Account, 'id' | 'name' | 'currency'>;

/**
 * Home's Activity: how this week's spending compares with last week's, the week as seven capsules, and the latest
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
  const peak = Math.max(1, ...peek.days.map((d) => d.totalMinor));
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
          <View style={styles.days}>
            {peek.days.map((day) => {
              const weekday = parseLocalIsoDate(day.key).getDay();
              const share = day.totalMinor <= 0 ? 0 : hideAmounts ? HIDDEN_SHARE : day.totalMinor / peak;
              return (
                <View
                  key={day.key}
                  style={styles.day}
                  accessible
                  accessibilityLabel={[
                    day.today ? 'Today' : DAY_NAME[weekday],
                    !day.blank && !hideAmounts && formatMoney(day.totalMinor),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                >
                  <Capsule share={share} height={TRACK} />
                  <Text style={[styles.letter, day.today && styles.letterOn]}>{DAY_LETTER[weekday]}</Text>
                </View>
              );
            })}
          </View>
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
    tile: { ...tile(), marginHorizontal: SCREEN.gutter },
    week: { paddingTop: 8, paddingBottom: 10 },
    summary: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
    },
    change: { fontFamily: theme.font.bodyBold },
    days: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingHorizontal: 4 },
    day: { flex: 1, minWidth: 0, alignItems: 'center', rowGap: 6 },
    letter: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 14,
      color: theme.colors.textSecondary,
    },
    letterOn: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    entry: { borderTopWidth: 1, borderTopColor: theme.colors.borderSoft },
  })
);
