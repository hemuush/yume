import { useSaveOnce } from '@/hooks/useSaveOnce';
import { Appear } from '@/components/Appear';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { LoadFade } from '@/components/LoadFade';
import { useCallback, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getTidyUpReport,
  keepRepeatGroup,
  keepAsIncome,
  deleteNewestOfGroup,
  undoDeleteNewestOfGroup,
  moveToOpeningBalance,
  undoMoveToOpeningBalance,
  TidyUpReport,
  RepeatGroup,
  StartingBalanceGroup,
} from '@/db/tidyUp';
import { formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { haptics } from '@/lib/haptics';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { theme } from '@/constants/theme';
import { SkyHeader } from '@/features/home/SkyHeader';
import ReanimatedAnimated from 'react-native-reanimated';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { CategoryIcon } from '@/components/CategoryIcon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CardRowsSkeleton, SummarySkeleton } from '@/components/ListSkeleton';
import { useUndoToast } from '@/components/UndoToast';
import { Section } from '@/components/Section';
import { screenStyles as h, SCREEN } from '@/components/screenStyles';
import { dayMonthMaybeYear, longMonth, shortMonthYear } from '@/lib/dateLabels';
import { noBreak } from '@/lib/keepTogether';
import { errorMessage } from '@/lib/errorMessage';
import { categoryPath } from '@/lib/categoryLabel';
import { showAlert } from '@/components/AppDialog';
import { useAccent } from '@/theme/AccentContext';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { ListCard } from '@/components/SummaryCard';
import { homeInk } from '@/features/home/homeInk';
import { HomeWallpaper } from '@/features/home/HomeWallpaper';
import { themedStyles } from '@/theme/themedStyles';

/** "23 Sep 1:53 pm" from created_at (UTC, "YYYY-MM-DD HH:MM:SS"). */
const savedLabel = (createdAt: string) => {
  const d = new Date(`${createdAt.replace(' ', 'T')}Z`);
  return `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString(
    undefined,
    {
      hour: 'numeric',
      minute: '2-digit',
    }
  )}`;
};

/** One of the checks Tidy up runs: ticked when it found nothing, flagged with what it found. */
function Check({ label, found }: { label: string; found: string | null }) {
  return (
    <View style={styles.check} accessible accessibilityLabel={`${label}: ${found ?? 'none found'}`}>
      <View style={[styles.checkMark, found ? styles.checkTodo : styles.checkOk]}>
        <Feather
          name={found ? 'alert-circle' : 'check'}
          size={13}
          color={found ? theme.colors.expenseText : theme.colors.incomeText}
        />
      </View>
      <Text style={styles.checkLabel}>{label}</Text>
      <Text style={[styles.checkFound, !!found && styles.checkFoundTodo]}>{found ?? 'None'}</Text>
    </View>
  );
}

/**
 * Tidy up (Settings → Alerts & backup): data that looks off, each with a fix (duplicate entry, old balance
 * logged as income). Fixes are undoable from the toast; "keep" choices are remembered.
 */
export default function TidyUpScreen() {
  const insets = useSafeAreaInsets();
  const { secondary } = useAccent();
  // The header sits over the page and shrinks as it scrolls.
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('tidy-up');
  const { show: showUndo } = useUndoToast();
  const { hideAmounts } = usePrivacy();
  // Savings and investment amounts stay masked here too while hidden.
  const money = (minor: number, savings: boolean, currency: string) =>
    formatMaskableMoney(minor, { currency, masked: hideAmounts && savings });
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const [report, setReport] = useState<TidyUpReport | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setReport(await getTidyUpReport());
  }, []);
  const { loaded, hasData, loadError, reload } = useScreenLoad(load);

  /** Runs one fix, refreshes, and tells the rest of the app the ledger changed. */
  const act = (fix: () => Promise<void>, failTitle: string) =>
    runAction(async () => {
      if (busy) return;
      setBusy(true);
      try {
        await fix();
        emitTransactionsChanged();
        await reload();
      } catch (e) {
        showAlert(failTitle, errorMessage(e));
      } finally {
        setBusy(false);
      }
    });

  const deleteOne = (group: RepeatGroup) =>
    act(async () => {
      const snapshot = await deleteNewestOfGroup(group);
      haptics.warn();
      showUndo('Repeat moved to Recently deleted', async () => {
        await undoDeleteNewestOfGroup(snapshot);
        emitTransactionsChanged();
        await reload();
      });
    }, 'Couldn’t delete it');

  const keepBoth = (group: RepeatGroup) =>
    act(async () => {
      await keepRepeatGroup(group.key);
      haptics.tap();
    }, 'Couldn’t save that');

  const moveBalance = (group: StartingBalanceGroup) =>
    act(async () => {
      const move = await moveToOpeningBalance(group);
      haptics.confirm();
      showUndo(`Moved to ${group.accountName}’s opening balance`, async () => {
        await undoMoveToOpeningBalance(move);
        emitTransactionsChanged();
        await reload();
      });
    }, 'Couldn’t move it');

  const keepIncome = (group: StartingBalanceGroup) =>
    act(async () => {
      await keepAsIncome(group.key);
      haptics.tap();
    }, 'Couldn’t save that');

  const allTidy = report && report.repeats.length === 0 && report.startingBalances.length === 0;

  const checklist = report && (
    <View style={styles.checks}>
      <Check
        label="Same entry twice"
        found={
          report.repeats.length
            ? `${report.repeats.length} ${report.repeats.length === 1 ? 'group' : 'groups'}`
            : null
        }
      />
      <Check
        label="Old balances as income"
        found={
          report.startingBalances.length
            ? `${report.startingBalances.length} ${report.startingBalances.length === 1 ? 'group' : 'groups'}`
            : null
        }
      />
    </View>
  );
  const toLook = report ? report.repeats.length + report.startingBalances.length : 0;

  if (!hasData && loadError)
    return <ScreenLoadError title="Tidy up" message={loadError} onRetry={() => void reload()} />;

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
        <LoadFade loaded={loaded && !!report}>
          {loadError && (
            <Appear style={styles.errorBanner}>
              <Text style={styles.errorTitle}>Couldn’t check your data</Text>
              <Text style={styles.errorDetail}>{loadError}</Text>
              <PrimaryButton title="Retry" compact variant="secondary" onPress={() => void reload()} />
            </Appear>
          )}

          {!loaded || !report ? (
            <>
              <SummarySkeleton />
              <View style={{ marginTop: 16 }}>
                <CardRowsSkeleton rows={3} />
              </View>
            </>
          ) : (
            <>
              <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={styles.hero}>
                <View style={styles.heroLead}>
                  <View style={styles.heroText}>
                    <Text style={styles.heroLabel}>{allTidy ? 'All tidy' : 'To look at'}</Text>
                    <Text style={styles.heroFigure} numberOfLines={1} adjustsFontSizeToFit>
                      {allTidy ? 'Nothing to fix' : `${toLook} ${toLook === 1 ? 'thing' : 'things'}`}
                    </Text>
                  </View>
                  <View style={[styles.pill, allTidy && styles.pillOk]}>
                    <Text style={[styles.pillText, allTidy && styles.pillTextOk]}>
                      {allTidy ? 'All clear' : 'Fixes can be undone'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.heroLine}>
                  {allTidy
                    ? 'Nothing looks off. Suu checks again whenever you open this.'
                    : 'might not be what you meant'}
                </Text>
                {checklist}
              </LinearGradient>

              {report.repeats.length > 0 && (
                <Section compact title="Same entry twice?">
                  <ListCard>
                    {report.repeats.map((g, i) => (
                      <View key={g.key} style={[styles.item, i > 0 && h.divider]}>
                        <View style={styles.itemTop}>
                          <CategoryIcon
                            name={g.type === 'transfer' ? 'swap-horizontal' : (g.categoryIcon ?? 'tag')}
                            color={g.type === 'transfer' ? secondary : (g.categoryColor ?? undefined)}
                          />
                          <View style={h.mid}>
                            <Text style={h.title} numberOfLines={2}>
                              {money(g.amountMinor, g.isSavings, g.currency)} ·{' '}
                              {g.type === 'transfer'
                                ? `${g.accountName} → ${g.toAccountName ?? '—'}`
                                : `${g.categoryName ? categoryPath(g.categoryName, g.parentName) : '—'} · ${g.accountName}`}
                            </Text>
                            <Text style={h.sub}>
                              {dayMonthMaybeYear(g.date)} ·{' '}
                              {g.ids.length === 2 ? 'saved' : `${g.ids.length} times, saved`}{' '}
                              {g.savedAt.map(savedLabel).join(' and ')}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.actions}>
                          <PrimaryButton
                            title="Keep both"
                            onPress={() => keepBoth(g)}
                            disabled={busy}
                            style={styles.action}
                          />
                          <PrimaryButton
                            title={g.ids.length === 2 ? 'Delete one' : 'Delete newest'}
                            variant="secondary"
                            onPress={() => deleteOne(g)}
                            disabled={busy}
                            style={styles.action}
                          />
                        </View>
                      </View>
                    ))}
                  </ListCard>
                </Section>
              )}

              {report.startingBalances.length > 0 && (
                <Section compact title="Old balances logged as income">
                  <ListCard>
                    {report.startingBalances.map((g, i) => {
                      const one = g.ids.length === 1;
                      const when = one
                        ? dayMonthMaybeYear(g.firstDate)
                        : `${g.ids.length} entries, ${noBreak(`${shortMonthYear(g.firstDate)} – ${shortMonthYear(g.lastDate)}`)}`;
                      return (
                        <View key={g.key} style={[styles.item, i > 0 && h.divider]}>
                          <View style={styles.itemTop}>
                            <CategoryIcon name="arrow-collapse-down" color={theme.colors.idCoralDeep} />
                            <View style={h.mid}>
                              <Text style={h.title} numberOfLines={2}>
                                {money(g.totalMinor, g.isSavings, g.currency)} · {g.categoryName} ·{' '}
                                {g.accountName}
                              </Text>
                              <Text style={h.sub}>
                                {when}. If {one ? 'this is' : 'these are'} money {g.accountName} already had,
                                move {one ? 'it' : 'them'} to its opening balance.
                              </Text>
                            </View>
                          </View>
                          <View style={styles.afterPane}>
                            <Text style={styles.afterText}>
                              Income {one ? `in ${longMonth(g.firstDate)}` : 'across those months'}
                            </Text>
                            <Text style={styles.afterBold}>
                              −{money(g.totalMinor, g.isSavings, g.currency)}
                            </Text>
                          </View>
                          <View style={styles.afterPane}>
                            <Text style={styles.afterText}>{g.accountName}’s balance</Text>
                            <Text style={[styles.afterBold, { color: theme.colors.incomeText }]}>
                              Stays the same
                            </Text>
                          </View>
                          <View style={styles.actions}>
                            <PrimaryButton
                              title={one ? 'It’s real income' : 'They’re real income'}
                              variant="secondary"
                              onPress={() => keepIncome(g)}
                              disabled={busy}
                              style={styles.action}
                            />
                            <PrimaryButton
                              title="Move to opening balance"
                              onPress={() => moveBalance(g)}
                              disabled={busy}
                              style={styles.action}
                            />
                          </View>
                        </View>
                      );
                    })}
                  </ListCard>
                </Section>
              )}
            </>
          )}
        </LoadFade>
      </ReanimatedAnimated.ScrollView>
      <SkyHeader collapse={collapse} title="Tidy up" showBack hideUser wallpaper />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    hero: {
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 8,
      borderRadius: 24,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    heroLead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
    heroText: { flexShrink: 1, minWidth: 0 },
    heroLabel: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    heroFigure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 32,
      lineHeight: 38,
      letterSpacing: -1,
      color: homeInk.text,
    },
    heroLine: { fontFamily: theme.font.body, fontSize: 12.5, color: homeInk.secondary },
    pill: {
      marginTop: 2,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 14,
      backgroundColor: homeInk.chip,
    },
    pillOk: { backgroundColor: theme.colors.incomeTint },
    pillText: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: homeInk.link },
    pillTextOk: { color: theme.colors.incomeText },
    checks: {
      marginTop: 8,
      paddingTop: 4,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: homeInk.divider,
    },
    check: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
    checkMark: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    checkOk: { backgroundColor: theme.colors.incomeTint },
    checkTodo: { backgroundColor: theme.colors.expenseTint },
    checkLabel: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 13, color: homeInk.text },
    checkFoundTodo: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText },
    checkFound: { fontFamily: theme.font.bodyMedium, fontSize: 12.5, color: homeInk.secondary },
    // What a fix changes: one small pane per line under the item.
    afterPane: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginLeft: 50,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 14,
      backgroundColor: theme.colors.tray,
    },
    afterText: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
    },
    afterBold: { fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.textPrimary },
    item: { paddingHorizontal: 14, paddingVertical: 12, gap: 6 },
    itemTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
    action: { flexShrink: 1 },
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
    },
  })
);
