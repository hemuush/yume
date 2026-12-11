import { useSaveOnce } from '@/hooks/useSaveOnce';
import { gluePiece } from '@/lib/keepTogether';
import { Appear } from '@/components/Appear';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { LoadFade } from '@/components/LoadFade';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useCallback, useMemo, useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { SkyHeader, HeaderSummary } from '@/features/home/SkyHeader';
import ReanimatedAnimated from 'react-native-reanimated';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { EmptyState } from '@/components/EmptyState';
import { CardRowsSkeleton } from '@/components/ListSkeleton';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Amount } from '@/components/Amount';
import { theme } from '@/constants/theme';
import { screenStyles as h, SCREEN } from '@/components/screenStyles';
import { listCategories } from '@/db/categories';
import { inParent } from '@/lib/categoryLabel';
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
import { withPressed } from '@/lib/pressed';
import { dayMonthMaybeYear } from '@/lib/dateLabels';
import { Category, Account } from '@/types';
import { showAlert } from '@/components/AppDialog';
import { isSavingsEntry } from '@/lib/privateSummary';
import { savingsAccountIdsOf } from '@/lib/account';
import { useAccent } from '@/theme/AccentContext';
import { ListCard } from '@/components/SummaryCard';
import Feather from '@expo/vector-icons/Feather';
import { homeInk } from '@/features/home/homeInk';
import { HomeWallpaper } from '@/features/home/HomeWallpaper';
import { DaysLeftRing } from '@/features/profile/DaysLeftRing';
import { themedStyles } from '@/theme/themedStyles';

/** Rows drawn at a time; "Show more" adds another page. The count and Delete all still cover every entry. */
const PAGE = 100;
/** An entry with this many days or fewer left is leaving soon. */
const LAST_WEEK = 7;

/**
 * Entries deleted in the last 30 days, newest first, each with a Restore button that puts it back exactly
 * as it was. Reached from Profile › Settings › Alerts & backup.
 */
export default function RecentlyDeletedScreen() {
  const insets = useSafeAreaInsets();
  const { secondary } = useAccent();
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

  const restore = (entry: DeletedEntry) =>
    runAction(async () => {
      setBusyId(entry.id);
      try {
        await restoreDeletedEntry(entry.id);
        haptics.confirm();
        emitTransactionsChanged();
        await reload();
      } catch (e) {
        showAlert('Couldn’t restore it', errorMessage(e));
      } finally {
        setBusyId(null);
      }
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

  const categoryOf = (id: string | null) => (id ? categories.find((c) => c.id === id) : undefined);
  // "Hide savings & investment amounts" covers a savings category and a transfer into or out of savings alike.
  const categoriesById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const savingsIds = useMemo(() => savingsAccountIdsOf(accounts), [accounts]);
  const isSavings = (entry: DeletedEntry) =>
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
  const parentOf = (cat: Category | undefined) =>
    cat?.parentId ? categories.find((c) => c.id === cat.parentId)?.name : undefined;

  if (!hasData && loadError)
    return <ScreenLoadError title="Recently deleted" message={loadError} onRetry={() => void reload()} />;

  return (
    <View style={styles.container}>
      <HomeWallpaper />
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
            <Appear style={styles.errorBanner}>
              <Text style={styles.errorTitle}>Couldn&rsquo;t load Recently deleted</Text>
              <Text style={styles.errorDetail}>{loadError}</Text>
              <PrimaryButton title="Retry" compact variant="secondary" onPress={() => void reload()} />
            </Appear>
          )}
          {!loaded ? (
            <View style={{ marginTop: theme.layout.screenTopGap }}>
              <CardRowsSkeleton rows={3} />
            </View>
          ) : entries.length === 0 ? (
            <EmptyState
              title="Nothing here"
              subtitle="Entries you delete wait here for 30 days, then they’re gone for good."
            />
          ) : (
            <>
              <View style={styles.info}>
                <Feather name="clock" size={17} color={theme.colors.textMuted} />
                <Text style={styles.infoText}>
                  Kept for 30 days, then gone for good. Restored entries go back where they were.
                </Text>
                <Pressable
                  onPress={emptyAll}
                  disabled={busyId != null}
                  accessibilityRole="button"
                  accessibilityLabel="Delete all for good"
                  accessibilityState={{ disabled: busyId != null }}
                  hitSlop={8}
                  style={withPressed(styles.deleteAll)}
                >
                  <Text style={styles.deleteAllText}>Delete all</Text>
                </Pressable>
              </View>
              <View style={styles.chips} accessibilityRole="radiogroup">
                {(
                  [
                    { value: 'all', label: `All ${entries.length}` },
                    { value: 'soon', label: `Leaving soon ${soonCount}` },
                  ] as const
                ).map((chip) => {
                  const on = filter === chip.value;
                  return (
                    <Pressable
                      key={chip.value}
                      onPress={() => {
                        setFilter(chip.value);
                        setShown(PAGE);
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on, selected: on }}
                      style={withPressed([styles.chip, on && styles.chipOn])}
                    >
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{chip.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {groups.total === 0 && <Text style={styles.noneSoon}>Nothing is leaving this week.</Text>}
              {groups.list.map((g) => (
                <View key={g.title}>
                  <View style={styles.groupHead}>
                    <View style={[styles.groupDot, g.soon && styles.groupDotSoon]} />
                    <Text style={[styles.groupTitle, g.soon && styles.groupTitleSoon]}>
                      {g.title} · {g.count}
                    </Text>
                  </View>
                  <ListCard>
                    {g.items.map((entry, i) => {
                      const cat = categoryOf(entry.categoryId);
                      const isTransfer = entry.type === 'transfer';
                      const title = isTransfer ? 'Transfer' : (cat?.name ?? 'Uncategorised');
                      const where =
                        entry.note.trim() || accounts.find((a) => a.id === entry.accountId)?.name || '';
                      // Two lines, so a long note can be cut without taking the date and the time left with it:
                      // what it was, then when and how long it stays (each piece whole, never split by a wrap).
                      const what = entry.blockedReason
                        ? entry.blockedReason
                        : [isTransfer ? undefined : inParent(parentOf(cat)), where]
                            .filter(Boolean)
                            .join(' · ');
                      const when = entry.blockedReason
                        ? null
                        : [
                            dayMonthMaybeYear(entry.date),
                            `${entry.daysLeft} day${entry.daysLeft === 1 ? '' : 's'} left`,
                          ]
                            .map(gluePiece)
                            .join(' · ');
                      return (
                        <View key={entry.id} style={[h.row, i > 0 && h.divider]}>
                          <DaysLeftRing daysLeft={entry.daysLeft}>
                            <CategoryIcon
                              name={isTransfer ? 'swap-horizontal' : (cat?.icon ?? 'tag')}
                              color={isTransfer ? secondary : (cat?.color ?? theme.colors.textMuted)}
                              square={38}
                              round
                            />
                          </DaysLeftRing>
                          <View style={h.mid}>
                            <Text style={h.title} numberOfLines={2}>
                              {title}
                            </Text>
                            {!!what && (
                              <Text style={h.sub} numberOfLines={when ? 1 : 2}>
                                {what}
                              </Text>
                            )}
                            {!!when && <Text style={[h.sub, what ? styles.subNext : null]}>{when}</Text>}
                          </View>
                          <Text
                            style={[
                              h.amount,
                              entry.type === 'expense' && h.expense,
                              entry.type === 'income' && h.income,
                            ]}
                          >
                            {entry.type === 'expense' ? '−' : entry.type === 'income' ? '+' : ''}
                            <Amount
                              minor={entry.amountMinor}
                              currency={accounts.find((a) => a.id === entry.accountId)?.currency}
                              sensitive={isSavings(entry)}
                            />
                          </Text>
                          {!entry.blockedReason && (
                            <Pressable
                              onPress={() => void restore(entry)}
                              disabled={busyId != null}
                              hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                              accessibilityRole="button"
                              accessibilityLabel={`Restore ${title}${entry.note ? `, ${entry.note}` : ''}`}
                              style={withPressed(styles.restore)}
                            >
                              <Text style={styles.restoreText}>{busyId === entry.id ? '…' : 'Restore'}</Text>
                            </Pressable>
                          )}
                        </View>
                      );
                    })}
                  </ListCard>
                </View>
              ))}
              {groups.total > shown && (
                <Pressable
                  onPress={() => setShown((n) => n + PAGE)}
                  accessibilityRole="button"
                  style={withPressed(styles.more)}
                  hitSlop={8}
                >
                  <Text style={styles.moreText}>{`Show ${Math.min(PAGE, groups.total - shown)} more`}</Text>
                </Pressable>
              )}
            </>
          )}
        </LoadFade>
      </ReanimatedAnimated.ScrollView>
      <SkyHeader
        collapse={collapse}
        summary={
          entries && entries.length > 0 ? (
            <HeaderSummary
              figure={String(entries.length)}
              rest={entries.length === 1 ? 'entry to restore' : 'entries to restore'}
              dot={theme.colors.slice.debt}
            />
          ) : undefined
        }
        title="Recently deleted"
        showBack
        hideUser
        wallpaper
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    info: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginHorizontal: SCREEN.gutter + 6,
      marginTop: 2,
    },
    infoText: {
      flex: 1,
      fontFamily: theme.font.body,
      fontSize: 12.5,
      lineHeight: 17,
      color: theme.colors.textSecondary,
    },
    deleteAll: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
    deleteAllText: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: theme.colors.expenseText },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginHorizontal: SCREEN.gutter, marginTop: 2 },
    chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22 },
    chipOn: { backgroundColor: homeInk.chip },
    chipText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textSecondary },
    chipTextOn: { color: homeInk.link },
    noneSoon: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textMuted,
      textAlign: 'center',
      marginTop: 24,
    },
    groupHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginHorizontal: SCREEN.gutter + 6,
      marginTop: 12,
      marginBottom: 5,
    },
    groupDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: theme.colors.link },
    groupDotSoon: { backgroundColor: theme.colors.warnInk },
    groupTitle: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: theme.colors.textSecondary },
    groupTitleSoon: { color: theme.colors.warnInk },
    restore: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: theme.radius.pill,
      backgroundColor: homeInk.chip,
    },
    /** The second line under an entry's title sits right under the first. */
    subNext: { marginTop: 0 },
    restoreText: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: homeInk.link },
    more: { alignSelf: 'center', marginTop: 16, paddingVertical: 10, paddingHorizontal: 16 },
    moreText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    errorBanner: {
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
      marginBottom: 4,
      padding: 14,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.expenseTint,
      borderWidth: theme.border.thin,
      borderColor: theme.colors.expense,
    },
    errorTitle: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.expenseText },
    errorDetail: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 3,
      lineHeight: 16,
    },
  })
);
