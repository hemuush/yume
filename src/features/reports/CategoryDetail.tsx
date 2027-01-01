import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { CategoryIcon } from '@/components/CategoryIcon';
import { ErrorBanner } from '@/components/ErrorBanner';
import { SegmentedControl } from '@/components/SegmentedControl';
import { ROW_GAP } from '@/components/rowMetrics';
import { theme } from '@/constants/theme';
import { SECTION_TITLE } from '@/constants/textStyles';
import { styles as shared } from './reports.styles';
import { themedStyles } from '@/theme/themedStyles';
import { useAccent } from '@/theme/AccentContext';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { dayMonth } from '@/lib/dateLabels';
import { errorMessage } from '@/lib/errorMessage';
import { toLocalIsoDate } from '@/lib/date';
import { getCategoryOverview, usualMonthly, type CategoryOverview } from '@/db/reports';
import { listAccounts, listCategories, listTransactions } from '@/db/ledger';
import { countedRange } from '@/db/countedRange';
import { usePrivacy } from '@/theme/PrivacyContext';
import { getDefaultCurrency } from '@/db/settings';
import type { Account, Category, DateRange, Transaction } from '@/types';
import { MonthBars } from './MonthBars';

/** Entries listed in the sheet; the rest are a link away. */
const SHOWN = 6;

type Order = 'latest' | 'biggest';

interface Loaded {
  overview: CategoryOverview;
  entries: Transaction[];
  accounts: Account[];
  categories: Category[];
}

/**
 * Under a category's split in Reports' breakdown sheet: its last six months, and the period's entries, newest or
 * biggest first, so the question "where did it go" is answered without leaving the report.
 */
export function CategoryDetail({
  categoryId,
  name,
  kind,
  range,
  version,
  onOpenEntry,
  onLeave,
}: {
  categoryId: string;
  name: string;
  kind: 'expense' | 'income';
  range: DateRange;
  /** Reads again after a change to the ledger. */
  version: number;
  onOpenEntry: (tx: Transaction) => void;
  /** Closes the sheet before going to another screen. */
  onLeave: () => void;
}) {
  const { accent } = useAccent();
  const { hideAmounts } = usePrivacy();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [order, setOrder] = useState<Order>('latest');
  const { start, end } = range;
  useEffect(() => {
    let live = true;
    setError(null);
    (async () => {
      const currency = await getDefaultCurrency();
      const [overview, entries, accounts, categories] = await Promise.all([
        getCategoryOverview(categoryId, kind, { start, end }),
        listTransactions({
          currency,
          categoryId,
          includeSubcategories: true,
          fromDate: start,
          toDate: countedRange({ start, end }).end,
        }),
        listAccounts(true),
        listCategories(true),
      ]);
      if (live) setLoaded({ overview, entries, accounts, categories });
    })().catch((e) => {
      if (live) setError(errorMessage(e));
    });
    return () => {
      live = false;
    };
  }, [categoryId, kind, start, end, version, attempt]);

  if (error)
    return (
      <ErrorBanner
        placement="flush"
        title="Couldn’t load this category’s entries"
        detail={error}
        onRetry={() => setAttempt((n) => n + 1)}
      />
    );
  if (!loaded)
    return (
      <ActivityIndicator accessibilityLabel="Loading entries" color={theme.colors.ink} style={styles.busy} />
    );

  const { overview, entries, accounts, categories } = loaded;
  // With amounts hidden, a family holding savings or investments lists nothing, as its own page does.
  const privateFamily = categories.some(
    (c) => c.isSensitive && (c.id === categoryId || c.parentId === categoryId)
  );
  if (hideAmounts && privateFamily) return null;
  const thisMonth = toLocalIsoDate(new Date()).slice(0, 7);
  const months = overview.months.filter((m) => m.month <= thisMonth);
  const sorted = order === 'latest' ? entries : [...entries].sort((a, b) => b.amountMinor - a.amountMinor);
  // Activity shows one month at a time.
  const singleMonth = start.slice(0, 7) === end.slice(0, 7);
  return (
    <View style={styles.block}>
      {months.some((m) => m.totalMinor > 0) && (
        <View style={[shared.tile, styles.chart]}>
          <MonthBars months={months} usualMinor={usualMonthly(months)} />
        </View>
      )}
      {entries.length > 0 && (
        <View>
          <View style={styles.head}>
            <Text style={styles.title} accessibilityRole="header">
              {entries.length === 1 ? '1 entry' : `${entries.length} entries`}
            </Text>
            {entries.length > 1 && (
              <View style={styles.order}>
                <SegmentedControl<Order>
                  options={[
                    { label: 'Latest', value: 'latest' },
                    { label: 'Biggest', value: 'biggest' },
                  ]}
                  value={order}
                  onChange={setOrder}
                  compact
                />
              </View>
            )}
          </View>
          <View style={shared.tile}>
            {sorted.slice(0, SHOWN).map((tx, i) => {
              const account = accounts.find((a) => a.id === tx.accountId);
              const cat = categories.find((c) => c.id === tx.categoryId);
              const back = kind === 'expense' && tx.type === 'income';
              return (
                <Pressable
                  key={tx.id}
                  onPress={() => onOpenEntry(tx)}
                  style={withPressedTint(accent, styles.row)}
                  accessibilityRole="button"
                  accessibilityLabel={`${tx.note || name}, ${dayMonth(tx.date)}. Open entry`}
                >
                  {i > 0 && <View style={shared.rowRule} />}
                  <CategoryIcon name={cat?.icon ?? 'tag'} color={cat?.color} />
                  <View style={styles.mid}>
                    <Text style={styles.name} numberOfLines={2}>
                      {tx.note || name}
                    </Text>
                    <Text style={styles.sub}>
                      {[dayMonth(tx.date), account?.name].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <Text style={styles.amount}>
                    {back || kind === 'income' ? '+' : '−'}
                    <Amount minor={tx.amountMinor} exact />
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {entries.length > SHOWN && singleMonth && (
            <Pressable
              onPress={() => {
                onLeave();
                router.navigate(`/transactions?category=${categoryId}&month=${start.slice(0, 7)}`);
              }}
              style={withPressed(styles.all)}
              accessibilityRole="link"
            >
              <Text style={styles.allText}>{`All ${entries.length} in Activity ›`}</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    busy: { marginVertical: 16 },
    block: { marginTop: 14, gap: 14 },
    chart: { paddingVertical: 14 },
    head: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      minHeight: 44,
    },
    title: { ...SECTION_TITLE },
    order: { minWidth: 164 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 52,
      paddingVertical: theme.space.row,
    },
    mid: { flex: 1, minWidth: 0 },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    sub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    amount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    all: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    allText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
  })
);
