import { ScaleButton } from '@/components/ScaleButton';
import Animated from 'react-native-reanimated';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { Appear } from '@/components/Appear';
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDailySpendingGoal, setDailySpendingGoal, getDefaultCurrency } from '@/db/settings';
import { DailyGoalSheet } from '@/features/home/DailyGoalSheet';
import { getDailyGoalStreakSeries, DailyGoalStreakPoint, getTodaySpend } from '@/db/reports';
import { stageForStreak, GrowthStage } from '@/lib/gardenGrowth';
import { toLocalIsoDate } from '@/lib/date';
import { SkyHeader, HeaderSummary } from '@/components/SkyHeader';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { EmptyState } from '@/components/EmptyState';
import { Skeleton } from '@/components/Skeleton';
import { HomeWallpaper } from '@/components/HomeWallpaper';
import { GardenMonthCard } from './GardenMonthCard';
import { buildGardenMonth } from './gardenMonth';
import { gardenFrame, useSceneHeight } from './gardenFrame';
import { GardenScene } from './GardenScene';
import { FlickCard } from './FlickCard';
import { GardenMonthBack } from './GardenMonthBack';
import { theme } from '@/constants/theme';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { AmountField, AmountPadDock } from '@/components/AmountField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { FormError } from '@/components/FormError';
import { toMinor, formatMoney } from '@/lib/money';
import { styles } from './garden.styles';
import { errorMessage } from '@/lib/errorMessage';
import { usePrivacy } from '@/theme/PrivacyContext';

const POT_COUNT = 5;

function noteFor(stage: GrowthStage, streak: number): string {
  // A seed means a streak of exactly 0 today, and a day with nothing spent counts as kept: today has gone over.
  const days = `${streak} day${streak === 1 ? '' : 's'} running`;
  if (stage === 'seed') return 'Over today’s goal. A new streak can start tomorrow.';
  if (stage === 'sprout') return `${days}. ${3 - streak} more and it’s a sapling.`;
  if (stage === 'sapling') return `${days}. ${7 - streak} more and it blooms.`;
  return `${days}, in full bloom. A day over the goal starts it again from a seed.`;
}

/** Daily spending-goal progress and streak history, with provisional results for today. */
export default function GardenScreen() {
  const insets = useSafeAreaInsets();
  const sceneHeight = useSceneHeight();
  // The header sits over the page and shrinks as it scrolls; the amount pad's scroll tracking feeds it.
  const { collapse, headerHeight, scrollHandler } = useCollapsingHeader('garden');
  const [dailyGoalMinor, setDailyGoalMinor] = useState<number | null>(null);
  const [todaySpend, setTodaySpend] = useState<{
    minor: number;
    private: boolean;
    series: DailyGoalStreakPoint[];
  } | null>(null);
  const todaySpentMinor = todaySpend?.minor ?? 0;
  const { hideAmounts } = usePrivacy();
  const series = todaySpend?.private === hideAmounts ? todaySpend.series : [];
  // The first-run goal form, right in the empty garden rather than directions to Settings.
  const [currency, setCurrency] = useState('INR');
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [goalError, setGoalError] = useState<string | null>(null);
  const [goalSaving, setGoalSaving] = useState(false);

  const request = useRef(0);
  const load = useCallback(async () => {
    const call = ++request.current;
    const [goal, currency] = await Promise.all([getDailySpendingGoal(), getDefaultCurrency()]);
    const now = new Date();
    const day = toLocalIsoDate(now);
    const [streakSeries, todaySpend] = await Promise.all([
      // Back to the 1st (or the last five days, early in a month) for the bed and the month calendar.
      goal != null
        ? getDailyGoalStreakSeries(goal, Math.max(POT_COUNT, now.getDate()), day, hideAmounts)
        : Promise.resolve([]),
      goal != null ? getTodaySpend(day, hideAmounts) : Promise.resolve(0),
    ]);
    if (call !== request.current) return;
    setDailyGoalMinor(goal);
    setCurrency(currency);
    setTodaySpend({ minor: todaySpend, private: hideAmounts, series: streakSeries });
  }, [hideAmounts]);
  const { loaded, hasData, loadError, reload } = useScreenLoad(load);

  // A positive amount, saved as the daily goal (the same setting Home's goal sheet writes).
  const startGoal = async () => {
    setGoalError(null);
    const minor = toMinor(parseFloat(goalInput || '0'));
    if (!Number.isFinite(minor) || minor <= 0) {
      setGoalError('Enter a valid daily amount');
      return;
    }
    setGoalSaving(true);
    try {
      await setDailySpendingGoal(minor);
      await reload();
    } catch (e) {
      setGoalError(errorMessage(e));
    } finally {
      setGoalSaving(false);
    }
  };

  const startGoalOnce = useSaveOnce(startGoal);

  const today = toLocalIsoDate(new Date());
  const streakToday = series.length > 0 ? series[series.length - 1].streakDays : 0;
  // The bed shows the last five days; the calendar the whole month so far.
  const potDays = series.slice(-POT_COUNT);
  const month = buildGardenMonth(series, today);
  const stageToday = stageForStreak(streakToday);

  if (!hasData && loadError)
    return <ScreenLoadError title="Suu’s garden" message={loadError} onRetry={() => void reload()} />;

  if (!loaded && !loadError) {
    return (
      <View style={styles.container}>
        <HomeWallpaper />
        <SkyHeader title="Suu’s garden" showBack wallpaper />
        <View style={[gardenFrame.card, styles.sceneSkeleton, { height: sceneHeight }]}>
          {Array.from({ length: POT_COUNT }, (_, i) => (
            <View key={i} style={styles.skeletonPot}>
              <Skeleton width={30} height={40} radius={8} />
              <Skeleton width={36} height={11} radius={6} />
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <AmountPadDock scrollY={collapse.scrollY} navShade>
        {(scrollProps) => (
          <>
            <SkyHeader
              title="Suu’s garden"
              showBack
              wallpaper
              collapse={collapse}
              listInset={headerHeight}
              summary={
                streakToday > 0 ? (
                  <HeaderSummary
                    figure={`${streakToday}-day`}
                    rest="streak"
                    dot={theme.colors.secondaryDeep}
                  />
                ) : undefined
              }
            />
            <Animated.ScrollView
              {...scrollProps}
              onScroll={scrollHandler}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingTop: headerHeight,
                paddingBottom: theme.layout.screenScrollPad + insets.bottom,
              }}
            >
              {loadError && (
                <Appear style={styles.errorBanner}>
                  <Text style={styles.errorTitle}>Couldn’t load your garden</Text>
                  <Text style={styles.errorDetail}>{loadError}</Text>
                  <PrimaryButton title="Retry" compact variant="secondary" onPress={() => void reload()} />
                </Appear>
              )}

              {dailyGoalMinor == null ? (
                <EmptyState
                  scene="grow"
                  title="Set a daily goal to start"
                  subtitle="Each day you stay under it grows a plant."
                >
                  <AmountField
                    label="Amount per day"
                    value={goalInput}
                    onChangeText={setGoalInput}
                    placeholder="e.g. 800"
                  />
                  <FormError message={goalError} style={styles.goalError} />
                  <PrimaryButton
                    title={goalSaving ? 'Saving…' : 'Save goal'}
                    onPress={() => void startGoalOnce()}
                    loading={goalSaving}
                  />
                </EmptyState>
              ) : (
                <>
                  <FlickCard
                    front={
                      <GardenScene
                        days={potDays}
                        today={today}
                        // Empty only while the days are read again after amounts are hidden or shown.
                        note={series.length > 0 ? noteFor(stageToday, streakToday) : 'Adding up your days…'}
                        spentMinor={todaySpentMinor}
                        goalMinor={dailyGoalMinor}
                        showSun={todaySpend?.private === hideAmounts && !hideAmounts}
                        suuPose={streakToday > 0 ? 'default' : 'sleepy'}
                      />
                    }
                    back={<GardenMonthBack month={month} today={today} />}
                  />
                  <View style={styles.todayRow}>
                    <View style={styles.todayText}>
                      {todaySpend?.private === hideAmounts ? (
                        <>
                          <Text style={styles.todayFigure}>
                            {todaySpentMinor <= dailyGoalMinor
                              ? `${formatMoney(dailyGoalMinor - todaySpentMinor)} left today`
                              : `${formatMoney(todaySpentMinor - dailyGoalMinor)} over today’s goal`}
                          </Text>
                          <Text style={styles.summaryGoal}>
                            Spent {formatMoney(todaySpentMinor)} · goal {formatMoney(dailyGoalMinor)} a day
                          </Text>
                        </>
                      ) : (
                        <Text style={styles.summaryGoal}>
                          Daily goal · under {formatMoney(dailyGoalMinor)}
                        </Text>
                      )}
                    </View>
                    <ScaleButton
                      accessibilityRole="button"
                      accessibilityLabel="Change daily goal"
                      style={styles.editGoal}
                      onPress={() => setEditingGoal(true)}
                    >
                      <Text style={styles.editGoalText}>Edit goal</Text>
                    </ScaleButton>
                  </View>
                  {hideAmounts && (
                    <Text style={styles.introHint}>Sensitive spending isn’t counted here.</Text>
                  )}

                  <GardenMonthCard month={month} today={today} />
                </>
              )}
            </Animated.ScrollView>
          </>
        )}
      </AmountPadDock>
      <DailyGoalSheet
        visible={editingGoal}
        goalMinor={dailyGoalMinor}
        currency={currency}
        paceMinor={null}
        onClose={() => setEditingGoal(false)}
        onSaved={() => void reload()}
      />
    </View>
  );
}
