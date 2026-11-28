import { isFixedCategoryName } from '@/lib/fixedCategory';
import { Appear } from '@/components/Appear';
import { PurchaseCheck } from '@/features/whatif/PurchaseCheck';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { AmountPadDock } from '@/components/AmountField';
import { router, useLocalSearchParams } from 'expo-router';
import { openAdd } from '@/lib/openAdd';
import { getCategoryMonthlyAverages, getMonthlyCashFlow, CategoryBreakdownItem } from '@/db/reports';
import { savingAdvice, usualCash, type SavingAdvice } from '@/lib/savingAdvice';
import { SavingAdviceList } from '@/features/whatif/SavingAdvice';
import { formatMoney } from '@/lib/money';
import { listSavingsGoals } from '@/db/savingsGoals';
import { getAccountMonthlyGrowth } from '@/db/ledger';
import { goalProgress } from '@/lib/savingsGoalProgress';
import { projectedMonthlySpend, projectGoalPace } from '@/lib/whatIf';
import { SavingsGoal } from '@/types';
import { SkyHeader } from '@/features/home/SkyHeader';
import { SolidFade } from '@/components/SolidFade';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { EmptyState } from '@/components/EmptyState';
import { Section } from '@/components/Section';
import { Skeleton } from '@/components/Skeleton';
import { Chip } from '@/components/Chip';
import { Amount } from '@/components/Amount';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SummaryCard } from '@/components/SummaryCard';
import { HomeWallpaper } from '@/features/home/HomeWallpaper';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { styles } from '@/features/whatif/whatif.styles';
import { dayMonth } from '@/lib/dateLabels';
import { usePrivacy } from '@/theme/PrivacyContext';
import { daysUntilIsoDate } from '@/lib/date';

const CUT_OPTIONS = [5, 10, 20, 30, 40, 50];
const DEFAULT_CUT_PCT = 20;

function soonerLabel(days: number): string {
  if (days >= 14) return `${Math.round(days / 7)} weeks sooner`;
  if (days >= 7) return '1 week sooner';
  return `${days} day${days === 1 ? '' : 's'} sooner`;
}

/**
 * How full each pace bar is: the current pace fills the track, and the new date is the same fraction of it as
 * its days-to-go are of the current ones, so a bigger cut visibly shortens the bar. The floor keeps a tiny
 * bar visible. With no current date to compare against, the new bar is simply full.
 */
function paceBarWidths(pace: {
  currentEtaDate: string | null;
  newEtaDate: string | null;
  daysSooner: number;
}): { current: `${number}%`; next: `${number}%` } {
  const currentDays = pace.currentEtaDate ? Math.max(1, daysUntilIsoDate(pace.currentEtaDate)) : 0;
  const newShare =
    currentDays > 0 ? Math.min(1, Math.max(0.06, (currentDays - pace.daysSooner) / currentDays)) : 1;
  return {
    current: pace.currentEtaDate ? '100%' : '0%',
    next: pace.newEtaDate ? `${Math.round(newShare * 100)}%` : '0%',
  };
}

/** One goal date as a line from today, with a dot where it lands (like Plan's debt-free timeline). */
function PaceLane({ width, color, faded }: { width: `${number}%`; color: string; faded?: boolean }) {
  return (
    <View style={styles.paceTrack}>
      {width !== '0%' && (
        <>
          <View
            style={[
              styles.paceFill,
              { width, backgroundColor: color },
              faded && { opacity: theme.opacity.limit },
            ]}
          />
          <View style={[styles.paceDot, { left: width, borderColor: color }]} />
        </>
      )}
    </View>
  );
}

// It takes nothing from this page, so choosing a category or a cut does not draw it again.
const BeforeYouBuy = memo(PurchaseCheck);

/** How many category chips What-if shows before "N more". */
const CATEGORY_CHIPS = 6;

/**
 * Non-destructive sandbox: pick a category, cut its spend by a percentage, see how much sooner a savings
 * goal lands. Nothing is saved; numbers are recomputed client-side from existing data (src/lib/whatIf.ts).
 */
export default function WhatIfScreen() {
  const insets = useSafeAreaInsets();
  // The header sits over the page and shrinks as it scrolls.
  const { collapse, headerHeight, onJsScroll, onJsScrollEnd } = useCollapsingHeader('what-if');
  // `category` opens What-if with that category already chosen (from its category page).
  const { category: askedCategoryId, cut: askedCut } = useLocalSearchParams<{
    category?: string;
    cut?: string;
  }>();
  const [loadedCategories, setCategories] = useState<CategoryBreakdownItem[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [cutPct, setCutPct] = useState(() => {
    const cut = Number(askedCut);
    return CUT_OPTIONS.includes(cut) ? cut : DEFAULT_CUT_PCT;
  });
  const loadSeq = useRef(0);
  const [growthRevision, setGrowthRevision] = useState(0);
  const [growth, setGrowth] = useState<{ key: string; monthlyMinor: number | null } | null>(null);
  // Three completed months of income and spending, for the advice.
  const { hideAmounts } = usePrivacy();
  const [cash, setCash] = useState<(ReturnType<typeof usualCash> & { hideAmounts: boolean }) | null>(null);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    if (hideAmounts) setCash(null);
    const [avgs, goalList, flow] = await Promise.all([
      getCategoryMonthlyAverages(3),
      listSavingsGoals(),
      getMonthlyCashFlow(5, undefined, hideAmounts),
    ]);
    if (seq !== loadSeq.current) return;
    setCash({ ...usualCash(flow), hideAmounts });
    const spendable = avgs.filter((c) => c.totalMinor > 0 && (!hideAmounts || !c.isSensitive));
    const openGoals = goalList.filter(
      (g) => !g.archived && !goalProgress(g.currentAmountMinor, g.targetAmountMinor).done
    );
    setGrowthRevision(seq);
    setCategories(spendable);
    setGoals(openGoals);
    // Falls back to the first item when nothing is picked or the picked one left the list (spend went to 0,
    // goal finished/archived); otherwise a stale id survives and no chip renders active.
    setCategoryId((prev) => {
      if (prev && spendable.some((c) => c.categoryId === prev)) return prev;
      if (askedCategoryId && spendable.some((c) => c.categoryId === askedCategoryId)) return askedCategoryId;
      // Starts on the biggest category that is a choice (not rent or an EMI); any of them can still be picked.
      return (spendable.find((c) => !isFixedCategoryName(c.name)) ?? spendable[0])?.categoryId ?? null;
    });
    setGoalId((prev) => (prev && openGoals.some((g) => g.id === prev) ? prev : (openGoals[0]?.id ?? null)));
  }, [askedCategoryId, hideAmounts]);
  const { loaded, hasData, loadError, reload } = useScreenLoad(load);

  const categories = cash?.hideAmounts === hideAmounts ? loadedCategories : [];
  const selectedCategory = categories.find((c) => c.categoryId === categoryId) ?? null;
  // The biggest few, and whichever one is picked; the rest sit behind "N more".
  const [showAllCategories, setShowAllCategories] = useState(false);
  const bySpend = [...categories].sort((a, b) => b.totalMinor - a.totalMinor);
  const shownCategories = showAllCategories
    ? bySpend
    : bySpend.filter((c, i) => i < CATEGORY_CHIPS || c.categoryId === categoryId);
  const hiddenCount = bySpend.length - shownCategories.length;
  const selectedGoal = goals.find((g) => g.id === goalId) ?? null;
  const linkedAccountId = !hideAmounts && selectedGoal?.tracksAccount ? selectedGoal.linkedAccountId : null;
  const growthKey = linkedAccountId ? `${growthRevision}:${linkedAccountId}` : null;
  const visibleGrowth = growth?.key === growthKey ? growth : null;
  const [growthRetry, setGrowthRetry] = useState(0);
  useEffect(() => {
    if (!linkedAccountId || !growthKey) return;
    let active = true;
    void getAccountMonthlyGrowth(linkedAccountId)
      .then((monthlyMinor) => {
        if (active) setGrowth({ key: growthKey, monthlyMinor });
      })
      .catch(() => {
        if (active) setGrowth({ key: growthKey, monthlyMinor: null });
      });
    return () => {
      active = false;
    };
  }, [linkedAccountId, growthKey, growthRetry]);
  const cut = selectedCategory ? projectedMonthlySpend(selectedCategory.totalMinor, cutPct) : null;
  const pace =
    !hideAmounts && selectedGoal && cut && (!growthKey || visibleGrowth?.monthlyMinor != null)
      ? projectGoalPace(
          selectedGoal,
          cut.extraMinor,
          undefined,
          selectedGoal.tracksAccount ? (visibleGrowth?.monthlyMinor ?? 0) : undefined
        )
      : null;

  const advice: SavingAdvice[] =
    cash?.hideAmounts === hideAmounts
      ? savingAdvice(
          {
            ...cash,
            categories: categories.map((c) => ({ name: c.name, monthlyMinor: c.totalMinor })),
            openGoals: goals.length,
          },
          formatMoney
        )
      : [];

  const reset = () => setCutPct(DEFAULT_CUT_PCT);

  if (!hasData && loadError)
    return <ScreenLoadError title="What if…?" message={loadError} onRetry={() => void reload()} />;

  if (!loaded && !loadError) {
    return (
      <View style={styles.container}>
        <HomeWallpaper />
        <SkyHeader title="What if…?" showBack hideUser wallpaper />
        <SummaryCard style={styles.card}>
          <Skeleton width={120} height={12} radius={4} />
          <Skeleton width={200} height={10} radius={4} style={{ marginTop: 8 }} />
        </SummaryCard>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <HomeWallpaper />
      {/* "Before you buy" has an amount field: the app’s own pad docks under the page, as on Profile, instead of the
          phone keyboard. */}
      <AmountPadDock>
        {(scrollProps) => (
          <>
            <KeyboardAwareScrollView
              {...scrollProps}
              onScroll={(e) => {
                scrollProps.onScroll(e);
                onJsScroll(e.nativeEvent.contentOffset.y);
              }}
              onScrollEndDrag={onJsScrollEnd}
              onMomentumScrollEnd={onJsScrollEnd}
              contentContainerStyle={{
                paddingTop: headerHeight,
                paddingBottom: theme.layout.screenScrollPad + insets.bottom,
              }}
              keyboardShouldPersistTaps="handled"
              bottomOffset={20}
            >
              {/* The data arriving after the placeholders: one short fade, the header and wallpaper stay solid. */}
              <SolidFade>
                {loadError && (
                  <Appear style={styles.errorBanner}>
                    <Text style={styles.errorTitle}>Couldn’t load your data</Text>
                    <Text style={styles.errorDetail}>{loadError}</Text>
                    <PrimaryButton title="Retry" compact variant="secondary" onPress={() => void reload()} />
                  </Appear>
                )}

                {advice.length > 0 && (
                  <Section first compact title="Where you can save">
                    <SavingAdviceList advice={advice} />
                  </Section>
                )}

                {categories.length === 0 ? (
                  <EmptyState
                    title="Nothing to try yet"
                    subtitle="Log a few expenses first — this needs some real spending to project from."
                  >
                    <PrimaryButton
                      title="Add an expense"
                      variant="secondary"
                      onPress={() => void openAdd()}
                    />
                  </EmptyState>
                ) : (
                  <Section first={advice.length === 0} compact title="Spend a little less">
                    <SummaryCard style={styles.card}>
                      <Text style={styles.fieldLabel}>Cut spending on</Text>
                      <View style={styles.chipRow}>
                        {shownCategories.map((c) => (
                          <Chip
                            key={c.categoryId}
                            label={c.name}
                            active={c.categoryId === categoryId}
                            activeBorderColor={c.color}
                            onPress={() => setCategoryId(c.categoryId)}
                          />
                        ))}
                        {bySpend.length > CATEGORY_CHIPS && (
                          <Chip
                            label={showAllCategories ? 'Fewer' : `${hiddenCount} more`}
                            active={false}
                            onPress={() => setShowAllCategories((v) => !v)}
                          />
                        )}
                      </View>

                      <Text style={[styles.fieldLabel, { marginTop: 16 }]}>By how much</Text>
                      <View style={styles.chipRow}>
                        {CUT_OPTIONS.map((pct) => (
                          <Chip
                            key={pct}
                            label={`-${pct}%`}
                            active={pct === cutPct}
                            onPress={() => setCutPct(pct)}
                          />
                        ))}
                      </View>

                      {cut && selectedCategory && (
                        // Where it stands now, and where the cut takes it, a month.
                        <View style={styles.compare}>
                          <View style={styles.compareSide}>
                            <Text style={styles.compareLabel}>Now, a month</Text>
                            <Amount
                              minor={selectedCategory.totalMinor}
                              sensitive={selectedCategory.isSensitive}
                              style={styles.compareValue}
                            />
                          </View>
                          <Feather name="arrow-right" size={18} color={theme.colors.textMuted} />
                          <View style={[styles.compareSide, styles.compareRight]}>
                            <Text style={styles.compareLabel}>With the cut, a month</Text>
                            <Amount
                              minor={cut.newMonthlyMinor}
                              sensitive={selectedCategory.isSensitive}
                              style={[styles.compareValue, styles.compareNew]}
                            />
                          </View>
                        </View>
                      )}
                    </SummaryCard>

                    {goals.length === 0 ? (
                      <SummaryCard style={styles.goalCard}>
                        <Text style={styles.extraLabel}>No open savings goals</Text>
                        <Text style={[styles.avgLabel, { marginTop: 6 }]}>
                          Set a savings goal to see how much sooner this change could get you there.
                        </Text>
                        <PrimaryButton
                          title="Set a savings goal"
                          variant="secondary"
                          compact
                          onPress={() => router.push('/savings-goals')}
                          style={{ marginTop: 12, alignSelf: 'flex-start' }}
                        />
                      </SummaryCard>
                    ) : cut ? (
                      <SummaryCard style={styles.goalCard}>
                        <Text style={styles.extraLabel}>
                          Extra <Amount minor={cut.extraMinor} sensitive={selectedCategory?.isSensitive} /> /
                          month toward
                        </Text>
                        <View style={[styles.chipRow, { marginTop: 8 }]}>
                          {goals.map((g) => (
                            <Chip
                              key={g.id}
                              label={g.name}
                              active={g.id === goalId}
                              onPress={() => setGoalId(g.id)}
                            />
                          ))}
                        </View>

                        {growthKey && !visibleGrowth && (
                          <Text style={styles.neutralText}>Calculating this goal’s pace…</Text>
                        )}
                        {visibleGrowth?.monthlyMinor === null && (
                          <PrimaryButton
                            title="Retry goal pace"
                            variant="secondary"
                            onPress={() => {
                              setGrowth(null);
                              setGrowthRetry((n) => n + 1);
                            }}
                          />
                        )}
                        {pace && !pace.alreadyDone && (
                          <View style={styles.paceRow}>
                            <View>
                              <View style={styles.paceHeadRow}>
                                <Text style={styles.paceLabel}>Current pace</Text>
                                <Text style={styles.paceDate}>
                                  {pace.currentEtaDate ? dayMonth(pace.currentEtaDate) : '—'}
                                </Text>
                              </View>
                              <PaceLane
                                width={paceBarWidths(pace).current}
                                color={theme.colors.textMuted}
                                faded
                              />
                            </View>
                            <View style={{ marginTop: 8 }}>
                              <View style={styles.paceHeadRow}>
                                <Text style={styles.paceLabelStrong}>With this change</Text>
                                <Text style={styles.paceDateStrong}>
                                  {pace.newEtaDate ? dayMonth(pace.newEtaDate) : '—'}
                                </Text>
                              </View>
                              <PaceLane width={paceBarWidths(pace).next} color={theme.colors.income} />
                            </View>

                            {pace.daysSooner > 0 ? (
                              <Text style={styles.soonerText}>{soonerLabel(pace.daysSooner)}</Text>
                            ) : (
                              <Text style={styles.neutralText}>
                                {pace.currentEtaDate
                                  ? 'This change doesn’t move the date — try a bigger cut.'
                                  : selectedGoal?.tracksAccount
                                    ? 'Its account hasn’t grown in the last 3 months, so there’s no date to compare yet.'
                                    : 'Add a bit more progress to this goal first to project a date.'}
                              </Text>
                            )}
                          </View>
                        )}
                        {pace?.alreadyDone && (
                          <Text style={styles.soonerText}>Already reached — nice work.</Text>
                        )}
                      </SummaryCard>
                    ) : null}

                    <View style={styles.footer}>
                      <PrimaryButton title="Reset" variant="secondary" onPress={reset} />
                    </View>
                  </Section>
                )}
                <Section
                  compact
                  first={categories.length === 0 && advice.length === 0}
                  title="Before you buy"
                >
                  <BeforeYouBuy />
                </Section>
              </SolidFade>
            </KeyboardAwareScrollView>
            <SkyHeader collapse={collapse} summary={undefined} title="What if…?" showBack hideUser wallpaper>
              <Text style={styles.intro}>
                Try a change, see where it lands. Nothing here changes your money.
              </Text>
            </SkyHeader>
          </>
        )}
      </AmountPadDock>
    </View>
  );
}
