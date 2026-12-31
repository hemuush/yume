import { ScaleButton } from '@/components/ScaleButton';
import { Collapsible } from '@/components/Collapsible';
import { ErrorBanner } from '@/components/ErrorBanner';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { LoadFade } from '@/components/LoadFade';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { router } from 'expo-router';
import { pushOnce } from '@/lib/pushOnce';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getMonthToDateComparison } from '@/db/reports';
import { PACE_MIN_DAY } from '@/lib/pace';
import { listAccounts } from '@/db/ledger';
import { toLocalIsoDate } from '@/lib/date';
import { valueReminderLine } from '@/lib/investment';
import { getNotificationPrefs, getCachedCurrency, getCachedHideSensitiveAmounts } from '@/db/settings';
import { privateComparison } from '@/lib/privateSummary';
import { formatPctChange } from '@/lib/format';
import { formatMoney } from '@/lib/money';
import { haptics } from '@/lib/haptics';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { SkyHeader, HeaderSummary } from '@/components/SkyHeader';
import ReanimatedAnimated from 'react-native-reanimated';
import { useStableCallback } from '@/hooks/useStableCallback';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { EmptyState } from '@/components/EmptyState';
import { CardRowsSkeleton } from '@/components/ListSkeleton';
import { useUndoToast } from '@/components/UndoToast';
import { theme } from '@/constants/theme';
import { Section } from '@/components/Section';
import { SCREEN } from '@/components/screenStyles';
import { NeedsYouRow } from '@/features/home/NeedsYouRow';
import { NEEDS_TONE } from '@/features/home/needsTone';
import { HeaderIconButton } from '@/components/AppHeader';
import { ListCard, SummaryCard, summaryFigureBig, summaryNote } from '@/components/SummaryCard';
import { HomeWallpaper } from '@/components/HomeWallpaper';
import { SuuIllustration } from '@/components/SuuIllustration';
import { NeedsYouItem, NeedsYouTone } from '@/features/home/needsYou';
import {
  loadNeedsYou,
  dismissNeedsYou,
  restoreNeedsYou,
  snoozeBackupReminder,
  unsnoozeBackupReminder,
} from '@/features/home/needsYouData';
import { errorMessage } from '@/lib/errorMessage';
import { showAlert } from '@/components/AppDialog';
import { payCardRoute } from '@/lib/payCard';
import { themedStyles } from '@/theme/themedStyles';
import { AlertsHeroSkeleton } from '@/components/PageSkeletons';

const TONES: NeedsYouTone[] = ['urgent', 'warn', 'info'];
const GROUP_TITLE: Record<NeedsYouTone, string> = {
  urgent: 'Do first',
  warn: 'Coming up',
  info: 'When you can',
};
/** The top card's chips: how many are wanted at each urgency. */
const CHIP_WORD: Record<NeedsYouTone, string> = { urgent: 'now', warn: 'soon', info: 'later' };

/**
 * The bell's screen: the full list of what needs you, whose count is the number on Home's bell. The top card
 * gives what is to be paid soon (loan EMI and card bills; a count when there is nothing to pay), chips by urgency
 * and the most urgent item; the rest follow in groups. Dismiss hides an item until its situation changes
 * (undoable, restorable). Suu's check-in is a speech bubble from Suu, not an alert.
 */
export default function NeedsYouScreen() {
  const insets = useSafeAreaInsets();
  // The header sits over the page and shrinks as it scrolls.
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('alerts');
  const { show: showUndo } = useUndoToast();
  const [shown, setShown] = useState<NeedsYouItem[] | null>(null);
  const [dismissed, setDismissed] = useState<NeedsYouItem[]>([]);
  const [showDismissed, setShowDismissed] = useState(false);
  const [warm, setWarm] = useState(false);
  const [incomplete, setIncomplete] = useState(false);
  const [suuLines, setSuuLines] = useState<string[]>([]);

  // Only the newest load may land, and none after the page is gone: an older read that finishes late would bring back a
  // row that was dismissed or paid meanwhile.
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current += 1;
    },
    []
  );

  const load = useCallback(async () => {
    const id = ++request.current;
    const [needs, prefsResult, comparisonResult, accountsResult] = await Promise.allSettled([
      loadNeedsYou(),
      getNotificationPrefs(),
      // As Home's Suu line: with savings hidden, savings and investment spending leave the comparison. This month so
      // far is set against the same days of last month, not all of it, which would always read as "less" early on.
      getMonthToDateComparison().then((c) => privateComparison(c, getCachedHideSensitiveAmounts())),
      listAccounts(),
    ]);
    if (id !== request.current) return;
    if (needs.status === 'rejected') throw needs.reason;
    setShown(needs.value.shown);
    setDismissed(needs.value.dismissed);
    setIncomplete(
      needs.value.incomplete ||
        [prefsResult, comparisonResult, accountsResult].some((result) => result.status === 'rejected')
    );
    const enabled = prefsResult.status === 'fulfilled' && prefsResult.value.suuCheckins;
    const comparison = comparisonResult.status === 'fulfilled' ? comparisonResult.value : null;
    // Nothing spent in either stretch is nothing to compare, not "about the same".
    const pct =
      comparison && (comparison.current.expenseMinor > 0 || comparison.previous.expenseMinor > 0)
        ? comparison.expenseChangePct
        : null;
    const lines: string[] = [];
    // Too few days of the month to say anything fair about its pace before the 5th (as for the month forecast).
    if (enabled && pct != null && new Date().getDate() >= PACE_MIN_DAY) {
      lines.push(
        Math.abs(pct) < 0.5
          ? 'Your spending is about the same as at this point last month.'
          : pct < 0
            ? `You’re spending ${formatPctChange(pct)} less than at this point last month.`
            : `You’re spending ${formatPctChange(pct)} more than at this point last month.`
      );
    }
    const reminder =
      enabled && accountsResult.status === 'fulfilled'
        ? valueReminderLine(accountsResult.value, toLocalIsoDate(new Date()))
        : null;
    if (reminder) lines.push(reminder);
    setSuuLines(lines);
  }, []);
  const { loadError, reload } = useScreenLoad(load);

  const open = (item: NeedsYouItem) => {
    if (item.action === 'loans')
      // Its button says Pay, so it opens that EMI's payment, not the list of loans.
      pushOnce(item.loanId ? `/loans?pay=${item.loanId}` : '/loans');
    else if (item.action === 'budgets')
      pushOnce(item.budgetId ? `/budgets?budget=${item.budgetId}` : '/budgets');
    else if (item.action === 'reports') router.navigate('/reports');
    else if (item.action === 'tidy') pushOnce('/tidy-up');
    else if (item.action === 'record' && item.record)
      pushOnce({
        pathname: '/recurring',
        params: { tab: 'upcoming', upcoming: item.record.date, rule: item.record.ruleId },
      });
    else if (item.action === 'recurring' || item.action === 'shortfall') pushOnce('/recurring');
    else if (item.action === 'payCard' && item.payCard)
      pushOnce(payCardRoute(item.payCard.accountId, item.payCard.amountMinor));
    else pushOnce('/backup');
  };

  /** Takes an item off the shown list at once; the returned function puts it back where it was. */
  const hideOptimistically = (item: NeedsYouItem) => {
    const at = Math.max(0, shown?.findIndex((i) => i.key === item.key) ?? 0);
    setShown((prev) => prev?.filter((i) => i.key !== item.key) ?? prev);
    return () =>
      setShown((prev) =>
        !prev || prev.some((i) => i.key === item.key) ? prev : [...prev.slice(0, at), item, ...prev.slice(at)]
      );
  };

  // Items whose dismiss or snooze is being saved: a second tap before the row has gone would offer Undo twice.
  const hiding = useRef(new Set<string>());

  const dismiss = useStableCallback(async (item: NeedsYouItem) => {
    if (hiding.current.has(item.key)) return;
    hiding.current.add(item.key);
    haptics.tap();
    const putBack = hideOptimistically(item);
    setDismissed((prev) => [...prev, item]);
    try {
      await dismissNeedsYou(item.key);
    } catch (e) {
      // Nothing was saved, so the list goes back to how it was rather than claiming a dismissal.
      putBack();
      setDismissed((prev) => prev.filter((i) => i.key !== item.key));
      showAlert('Couldn’t dismiss', errorMessage(e));
      return;
    } finally {
      hiding.current.delete(item.key);
    }
    showUndo(`Dismissed ${item.title}`, async () => {
      await restoreNeedsYou(item.key);
      await reload();
    });
  });

  const bringBack = async (item: NeedsYouItem) => {
    haptics.tap();
    try {
      await restoreNeedsYou(item.key);
    } catch (e) {
      showAlert('Couldn’t show it again', errorMessage(e));
      return;
    }
    await reload();
  };

  const snooze = useStableCallback(async (item: NeedsYouItem) => {
    if (hiding.current.has(item.key)) return;
    hiding.current.add(item.key);
    const putBack = hideOptimistically(item);
    try {
      await snoozeBackupReminder();
    } catch (e) {
      putBack();
      showAlert('Couldn’t snooze', errorMessage(e));
      return;
    } finally {
      hiding.current.delete(item.key);
    }
    // Same as dismiss: a mis-tap can be taken back.
    showUndo(`Snoozed ${item.title}`, async () => {
      await unsnoozeBackupReminder();
      await reload();
    });
  });

  // The most pressing item sits in the top card when it is urgent; the groups below hold the rest.
  const first = shown?.find((i) => i.tone === 'urgent');
  // Only what is in the default currency can be added up; a card in another one keeps its own row.
  const toPay = (shown ?? [])
    .filter((i) => i.action === 'loans' || i.action === 'payCard')
    .filter((i) => !i.currency || i.currency === getCachedCurrency())
    .reduce((sum, i) => sum + (i.amountMinor ?? 0), 0);

  const row = (item: NeedsYouItem, divider: boolean, featured?: boolean) => (
    <NeedsYouRow
      key={item.key}
      item={item}
      divider={divider}
      featured={featured}
      onPress={() => open(item)}
      onSnooze={() => void snooze(item)}
      onDismiss={() => void dismiss(item)}
    />
  );

  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <SkyHeader
        collapse={collapse}
        listInset={headerHeight}
        summary={
          shown && shown.length > 0 ? (
            <HeaderSummary
              figure={String(shown.length)}
              rest={shown.length === 1 ? 'thing needs you' : 'things need you'}
              dot={theme.colors.slice.due}
            />
          ) : undefined
        }
        title="Alerts"
        actions={
          <HeaderIconButton
            icon="settings"
            label="Notification settings"
            glass
            onPress={() => pushOnce('/notification-settings')}
          />
        }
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
        <LoadFade loaded={shown !== null}>
          {loadError && (
            <ScreenLoadError
              title="what needs you"
              message={loadError}
              onRetry={() => void reload()}
              embedded
            />
          )}

          {!loadError && incomplete && (
            <ErrorBanner title="Some updates couldn’t load" onRetry={() => void reload()} />
          )}

          {shown === null ? (
            // Bones only while loading: a failed load shows just its banner.
            loadError ? null : (
              <View>
                <AlertsHeroSkeleton />
                <View style={{ marginTop: 12 }}>
                  <CardRowsSkeleton rows={3} />
                </View>
              </View>
            )
          ) : shown.length === 0 ? (
            incomplete || loadError ? null : (
              <EmptyState scene="clear" title="All caught up" subtitle="Nothing needs you right now.">
                <PrimaryButton
                  title="Notification settings"
                  variant="secondary"
                  compact
                  onPress={() => pushOnce('/notification-settings')}
                />
              </EmptyState>
            )
          ) : (
            <>
              <SummaryCard wash style={styles.top}>
                <View>
                  <Text style={summaryNote}>
                    {toPay > 0
                      ? shown.some((i) => i.action === 'payCard')
                        ? 'To pay soon, card bills included'
                        : 'To pay soon'
                      : 'Needs you'}
                  </Text>
                  <Text style={summaryFigureBig}>
                    {toPay > 0 ? formatMoney(toPay) : String(shown.length)}
                  </Text>
                  {toPay === 0 && (
                    <Text style={summaryNote}>
                      {shown.length === 1 ? 'thing needs you' : 'things need you'}
                    </Text>
                  )}
                </View>
                <View style={styles.chips}>
                  {TONES.map((t) => {
                    const count = shown.filter((i) => i.tone === t).length;
                    return count > 0 ? (
                      <View key={t} style={styles.chip}>
                        <View style={[styles.chipDot, { backgroundColor: NEEDS_TONE[t].color }]} />
                        <Text style={styles.chipText}>{`${count} ${CHIP_WORD[t]}`}</Text>
                      </View>
                    ) : null;
                  })}
                </View>
                {first && row(first, false, true)}
              </SummaryCard>
              {TONES.map((t) => {
                const group = shown.filter((i) => i.tone === t && i !== first);
                return group.length > 0 ? (
                  <Section key={t} compact title={GROUP_TITLE[t]} badge={group.length}>
                    <ListCard>{group.map((item, i) => row(item, i > 0))}</ListCard>
                  </Section>
                ) : null;
              })}
            </>
          )}

          {suuLines.length > 0 && (
            <View style={styles.suu}>
              <View style={styles.suuFace}>
                <SuuIllustration size={38} />
              </View>
              <View style={styles.suuLines}>
                {suuLines.map((line, i) => (
                  <Text key={`${i}:${line}`} style={styles.suuText}>
                    {line}
                  </Text>
                ))}
              </View>
            </View>
          )}

          {dismissed.length > 0 && (
            <>
              <ScaleButton
                onPressIn={() => setWarm(true)}
                onPress={() => {
                  haptics.tap();
                  setShowDismissed((v) => !v);
                }}
                style={styles.dismissedToggle}
                accessibilityRole="button"
                accessibilityState={{ expanded: showDismissed }}
              >
                <Text style={styles.dismissedToggleText}>
                  {showDismissed ? 'Hide dismissed' : `Show dismissed (${dismissed.length})`}
                </Text>
              </ScaleButton>
              <Collapsible open={showDismissed} warm={warm} estimate={dismissed.length * 64}>
                {() => (
                  <ListCard style={styles.dismissedList}>
                    {dismissed.map((item, i) => (
                      <NeedsYouRow
                        key={item.key}
                        item={{ ...item, snoozable: false }}
                        divider={i > 0}
                        onPress={() => open(item)}
                        onSnooze={() => {}}
                        onDismiss={() => void bringBack(item)}
                        dismissLabel="Show again"
                      />
                    ))}
                  </ListCard>
                )}
              </Collapsible>
            </>
          )}
        </LoadFade>
      </ReanimatedAnimated.ScrollView>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },

    top: { paddingVertical: 14, gap: 8 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surface,
    },
    chipDot: { width: 7, height: 7, borderRadius: 4 },
    chipText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.textPrimary },
    // Suu, then its lines in a bubble whose corner points back at it.
    suu: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginTop: 14,
      marginHorizontal: SCREEN.gutter,
    },
    suuFace: { width: 38, height: 38 },
    suuLines: {
      flex: 1,
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 8,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      borderTopLeftRadius: 4,
    },
    suuText: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
    },
    dismissedToggle: {
      minHeight: 44,
      justifyContent: 'center',
      alignSelf: 'center',
      marginTop: 8,
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    dismissedToggleText: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.link,
    },
    dismissedList: { borderColor: theme.colors.home.edge, borderWidth: StyleSheet.hairlineWidth },
  })
);
