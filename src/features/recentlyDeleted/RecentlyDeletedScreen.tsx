import { MovingRow } from '@/components/MovingRow';
import { ScaleButton } from '@/components/ScaleButton';
import { ShowMoreButton } from '@/components/ShowMoreButton';
import { ChoiceRow } from '@/components/ChoiceRow';
import { DeletedEntryRow } from './DeletedEntryRow';
import { RestoreElsewhereSheet } from './RestoreElsewhereSheet';
import { useStableCallback } from '@/hooks/useStableCallback';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { LoadFade } from '@/components/LoadFade';
import { useCallback, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { SkyHeader, HeaderSummary } from '@/components/SkyHeader';
import ReanimatedAnimated from 'react-native-reanimated';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { EmptyState } from '@/components/EmptyState';
import { FigureSkeleton } from '@/components/FigureSkeleton';
import { CardRowsSkeleton } from '@/components/ListSkeleton';
import { theme } from '@/constants/theme';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB, SECTION_TITLE } from '@/constants/textStyles';
import { SoftLight } from '@/components/SoftLight';
import { SCREEN } from '@/components/screenStyles';
import { listCategories } from '@/db/categories';
import { listAccounts } from '@/db/accounts';
import {
  listDeletedEntries,
  restoreDeletedEntry,
  emptyDeletedEntries,
  DeletedEntry,
} from '@/db/recentlyDeleted';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import { Category, Account } from '@/types';
import { showAlert } from '@/components/AppDialog';
import { isSavingsEntry } from '@/lib/privateSummary';
import { savingsAccountIdsOf } from '@/lib/account';
import { ListCard } from '@/components/SummaryCard';
import { HomeWallpaper } from '@/components/HomeWallpaper';
import { themedStyles } from '@/theme/themedStyles';
import { SECTION_GAP } from '@/constants/textStyles';

/** Rows drawn at a time; "Show more" adds another page. The count and Delete all still cover every entry. */
const PAGE = 100;
/** An entry with this many days or fewer left is leaving soon. */
const LAST_WEEK = 7;

/**
 * Entries deleted in the last 30 days, soonest to go first, each with a Restore button that puts it back exactly
 * as it was. Reached from Profile › Settings › Alerts & backup.
 */
export default function RecentlyDeletedScreen() {
  const insets = useSafeAreaInsets();
  // The header sits over the page and shrinks as it scrolls.
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('recently-deleted');
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const [entries, setEntries] = useState<DeletedEntry[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  // shortcut: a page of rows at a time, since a big tidy-up can leave thousands; swap for a virtualised list if
  // anyone needs to scroll through more than a few hundred at once.
  const [shown, setShown] = useState(PAGE);

  const load = useCallback(async () => {
    const [e, c, a] = await Promise.all([listDeletedEntries(), listCategories(true), listAccounts(true)]);
    setEntries(e);
    setCategories(c);
    setAccounts(a);
  }, []);
  const { loaded, hasData, loadError, reload } = useScreenLoad(load);

  const [filter, setFilter] = useState<'all' | 'soon'>('all');
  // Grouped by when they leave, soonest first: that is the thing to act on, not when they were deleted.
  const soonCount = useMemo(() => entries.filter((e) => e.daysLeft <= LAST_WEEK).length, [entries]);
  const groups = useMemo(() => {
    const sorted = [...entries].sort((a, b) => a.daysLeft - b.daysLeft);
    const listed = filter === 'soon' ? sorted.filter((e) => e.daysLeft <= LAST_WEEK) : sorted;
    const visible = listed.slice(0, shown);
    const soon = visible.filter((e) => e.daysLeft <= LAST_WEEK);
    const later = visible.filter((e) => e.daysLeft > LAST_WEEK);
    return {
      total: listed.length,
      list: [
        {
          title: 'Leaving this week',
          soon: true,
          items: soon,
          count: listed.filter((e) => e.daysLeft <= LAST_WEEK).length,
        },
        {
          title: 'Later',
          soon: false,
          items: later,
          count: listed.filter((e) => e.daysLeft > LAST_WEEK).length,
        },
      ].filter((g) => g.items.length > 0),
    };
  }, [entries, shown, filter]);

  // The entry whose account or category is gone, while another is picked for it.
  const [elsewhere, setElsewhere] = useState<DeletedEntry | null>(null);
  const restore = useStableCallback((entry: DeletedEntry) => {
    if (entry.blockedReason) {
      setElsewhere(entry);
      return;
    }
    void runAction(async () => {
      setBusyId(entry.id);
      try {
        await restoreDeletedEntry(entry.id);
        haptics.confirm();
        await reload();
        emitTransactionsChanged();
      } catch (e) {
        showAlert('Couldn’t restore it', errorMessage(e));
      } finally {
        setBusyId(null);
      }
    });
  });

  const emptyAll = () => {
    showAlert(
      'Delete all for good?',
      `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} will be gone for good. This can’t be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete all',
          style: 'destructive',
          onPress: () =>
            runAction(async () => {
              setBusyId('empty-all');
              try {
                await emptyDeletedEntries();
                haptics.warn();
                await reload();
              } catch (e) {
                showAlert('Couldn’t empty it', errorMessage(e));
              } finally {
                setBusyId(null);
              }
            }),
        },
      ]
    );
  };

  const accountsById = useMemo(() => new Map(accounts.map((account) => [account.id, account])), [accounts]);
  // "Hide savings & investment amounts" covers a savings category and a transfer into or out of savings alike.
  const categoriesById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const categoryOf = (id: string | null) => (id ? categoriesById.get(id) : undefined);
  const savingsIds = useMemo(() => savingsAccountIdsOf(accounts), [accounts]);
  // A transfer whose account is gone can't be shown not to be savings, so it stays covered too.
  const isSavings = (entry: DeletedEntry) =>
    (entry.type === 'transfer' &&
      (!accountsById.has(entry.accountId) || !accountsById.has(entry.toAccountId ?? ''))) ||
    isSavingsEntry(
      {
        type: entry.type,
        accountId: entry.accountId,
        toAccountId: entry.toAccountId,
        categoryId: entry.categoryId,
      },
      categoriesById,
      savingsIds
    );

  if (!hasData && loadError)
    return <ScreenLoadError title="Recently deleted" message={loadError} onRetry={() => void reload()} />;

  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <SkyHeader
        collapse={collapse}
        listInset={headerHeight}
        summary={
          entries.length > 0 ? (
            <HeaderSummary
              figure={String(entries.length)}
              rest={entries.length === 1 ? 'entry to restore' : 'entries to restore'}
              dot={theme.colors.slice.debt}
            />
          ) : undefined
        }
        title="Recently deleted"
        showBack
        wallpaper
      />
      <ReanimatedAnimated.ScrollView
        ref={scrollRef}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingTop: headerHeight,
          paddingBottom: theme.layout.screenScrollPad + insets.bottom,
        }}
      >
        <LoadFade loaded={loaded}>
          {loadError && (
            <ScreenLoadError
              title="your deleted entries"
              message={loadError}
              onRetry={() => void reload()}
              embedded
            />
          )}
          {!loaded ? (
            <View>
              <FigureSkeleton />
              <CardRowsSkeleton rows={3} subtitle />
            </View>
          ) : entries.length === 0 ? (
            <EmptyState
              scene="clear"
              title="Nothing here"
              subtitle="Deleted entries are kept here for 30 days."
            />
          ) : (
            <>
              <View style={styles.info}>
                <SoftLight />
                <Text style={styles.infoLabel}>Recently deleted</Text>
                <Text style={styles.infoFigure}>{entries.length}</Text>
                <Text style={styles.infoText}>Kept for 30 days, then gone for good.</Text>
              </View>
              <ChoiceRow<'all' | 'soon'>
                label="Deletion date"
                value={filter}
                style={styles.chips}
                options={[
                  { value: 'all', label: `All ${entries.length}` },
                  { value: 'soon', label: `Leaving soon ${soonCount}` },
                ]}
                onChange={(next) => {
                  setFilter(next);
                  setShown(PAGE);
                  scrollRef.current?.scrollTo({ y: 0, animated: false });
                }}
              />
              {groups.total === 0 && <Text style={styles.noneSoon}>Nothing is leaving this week.</Text>}
              {groups.list.map((g) => (
                <View key={g.title}>
                  <View style={styles.groupHead}>
                    <Text
                      accessibilityRole="header"
                      style={[styles.groupTitle, g.soon && styles.groupTitleSoon]}
                    >
                      {g.title} · {g.count}
                    </Text>
                  </View>
                  <ListCard>
                    {g.items.map((entry, i) => {
                      const category = categoryOf(entry.categoryId);
                      const account = accountsById.get(entry.accountId);
                      return (
                        <MovingRow key={entry.id}>
                          <DeletedEntryRow
                            entry={entry}
                            category={category}
                            parentName={category?.parentId ? categoryOf(category.parentId)?.name : undefined}
                            accountName={account?.name}
                            currency={account?.currency}
                            sensitive={isSavings(entry)}
                            divider={i > 0}
                            disabled={busyId != null}
                            restoring={busyId === entry.id}
                            onRestore={restore}
                          />
                        </MovingRow>
                      );
                    })}
                  </ListCard>
                </View>
              ))}
              {groups.total > shown && (
                <ShowMoreButton
                  count={Math.min(PAGE, groups.total - shown)}
                  onPress={() => setShown((n) => n + PAGE)}
                />
              )}
              {filter === 'all' && (
                <ScaleButton
                  onPress={emptyAll}
                  disabled={busyId != null}
                  accessibilityRole="button"
                  accessibilityLabel="Delete all for good"
                  accessibilityState={{ disabled: busyId != null }}
                  hitSlop={8}
                  style={styles.deleteAll}
                >
                  <Text style={styles.deleteAllText}>Delete all</Text>
                </ScaleButton>
              )}
            </>
          )}
        </LoadFade>
      </ReanimatedAnimated.ScrollView>
      {elsewhere && (
        <RestoreElsewhereSheet
          key={elsewhere.id}
          entry={elsewhere}
          accounts={accounts}
          categories={categories}
          onClose={() => setElsewhere(null)}
          onRestore={async (choice) => {
            await restoreDeletedEntry(elsewhere.id, new Date(), choice);
            setElsewhere(null);
            haptics.confirm();
            await reload();
            emitTransactionsChanged();
          }}
        />
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    info: { marginHorizontal: SCREEN.gutter, marginTop: theme.space.xl, marginBottom: 12 },
    infoLabel: FIGURE_LABEL,
    infoFigure: { ...FIGURE, marginTop: 4 },
    infoText: { ...FIGURE_SUB },
    deleteAll: {
      minHeight: 48,
      alignSelf: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
      marginTop: 8,
    },
    deleteAllText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.expenseText },
    chips: { marginHorizontal: SCREEN.gutter, marginTop: 2 },
    noneSoon: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textMuted,
      textAlign: 'center',
      marginTop: 16,
    },
    groupHead: {
      marginHorizontal: SCREEN.gutter,
      marginTop: SECTION_GAP.top,
      marginBottom: SECTION_GAP.bottom,
    },
    groupTitle: { ...SECTION_TITLE },
    groupTitleSoon: { color: theme.colors.warnInk },
  })
);
