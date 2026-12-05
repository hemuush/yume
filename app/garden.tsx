import { ScreenLoadError } from '@/components/ScreenLoadError';
import { Appear } from '@/components/Appear';
import { useCallback, useState } from 'react';
import { View, ScrollView, Pressable } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDailySpendingGoal, setDailySpendingGoal, getDefaultCurrency } from '@/db/settings';
import { DailyGoalSheet } from '@/features/home/DailyGoalSheet';
import { getDailyGoalStreakSeries, DailyGoalStreakPoint, getTodaySpend } from '@/db/reports';
import { stageForStreak, stageLabel, GrowthStage } from '@/lib/gardenGrowth';
import { parseLocalIsoDate, toLocalIsoDate } from '@/lib/date';
import { SkyHeader, HeaderSummary } from '@/features/home/SkyHeader';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { EmptyState } from '@/components/EmptyState';
import { Skeleton } from '@/components/Skeleton';
import { SuuIllustration } from '@/components/SuuIllustration';
import { Glass } from '@/components/Glass';
import { HomeWallpaper } from '@/features/home/HomeWallpaper';
import { GardenMonthCard } from '@/features/garden/GardenMonthCard';
import { buildGardenMonth } from '@/features/garden/gardenMonth';
import { GardenPlant } from '@/features/garden/GardenPlant';
import { theme } from '@/constants/theme';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { AmountField, AmountPadDock } from '@/components/AmountField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { toMinor, formatMoney } from '@/lib/money';
import { styles } from '@/features/garden/garden.styles';
import { errorMessage } from '@/lib/errorMessage';
import { shade } from '@/lib/color';
import { useAccent } from '@/theme/AccentContext';
import { usePrivacy } from '@/theme/PrivacyContext';

const POT_COUNT = 5;
const LEGEND_STAGES: GrowthStage[] = ['seed', 'sprout', 'sapling', 'bloom'];

function noteFor(stage: GrowthStage, streak: number): string {
  // `stage === 'seed'` only happens at streak exactly 0 (stageForStreak's threshold); today's logged spend
  // resolves the streak at once, so there is no separate in-between state to word differently.
  if (stage === 'seed')
    return 'No streak going right now — spend under today’s goal to plant the first seed.';
  if (stage === 'sprout')
    return `${streak} day${streak === 1 ? '' : 's'} running. A couple more and it’s a sapling.`;
  if (stage === 'sapling') return `${streak} days running — getting there. A full week and it blooms.`;
  return `${streak} days running — in full bloom. A day over the goal starts it again from a seed.`;
}

/** Daily spending-goal progress and streak history, with provisional results for today. */
export default function GardenScreen() {
  const insets = useSafeAreaInsets();
  const { secondary } = useAccent();
  // The header sits over the page and shrinks as it scrolls; the amount pad's scroll tracking feeds it.
  const { collapse, headerHeight, onJsScroll, onJsScrollEnd } = useCollapsingHeader('garden');
  const [dailyGoalMinor, setDailyGoalMinor] = useState<number | null>(null);
  const [series, setSeries] = useState<DailyGoalStreakPoint[]>([]);
  const [todaySpend, setTodaySpend] = useState<{ minor: number; private: boolean } | null>(null);
  const todaySpentMinor = todaySpend?.minor ?? 0;
  const { hideAmounts } = usePrivacy();
  // The first-run goal form, right in the empty garden rather than directions to Settings.
  const [currency, setCurrency] = useState('INR');
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [goalError, setGoalError] = useState<string | null>(null);
  const [goalSaving, setGoalSaving] = useState(false);

  const load = useCallback(async () => {
    const goal = await getDailySpendingGoal();
    setDailyGoalMinor(goal);
    setCurrency(await getDefaultCurrency());
    const [streakSeries, todaySpend] = await Promise.all([
      // Back to the 1st (or the last five days, early in a month) for the bed and the month calendar.
      goal != null
        ? getDailyGoalStreakSeries(goal, Math.max(POT_COUNT, new Date().getDate()))
        : Promise.resolve([]),
      goal != null ? getTodaySpend(undefined, hideAmounts) : Promise.resolve(0),
    ]);
    setSeries(streakSeries);
    setTodaySpend({ minor: todaySpend, private: hideAmounts });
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
        <SkyHeader title="Suu’s garden" showBack hideUser wallpaper />
        <View style={{ paddingTop: 20 }}>
          <Glass radius={28} style={[styles.bed, { marginTop: 0 }]}>
            {Array.from({ length: POT_COUNT }, (_, i) => (
              <View key={i} style={styles.pot}>
                <View style={styles.plantSlot}>
                  <Skeleton width={30} height={40} radius={8} />
                </View>
                <Skeleton width={36} height={11} radius={6} />
              </View>
            ))}
          </Glass>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <AmountPadDock>
        {(scrollProps) => (
          <>
            <ScrollView
              {...scrollProps}
              onScroll={(e) => {
                scrollProps.onScroll(e);
                onJsScroll(e.nativeEvent.contentOffset.y);
              }}
              onScrollEndDrag={onJsScrollEnd}
              onMomentumScrollEnd={onJsScrollEnd}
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

              <Text style={styles.intro}>Keep spending under your daily goal to grow your streak.</Text>

              {dailyGoalMinor == null ? (
                <EmptyState
                  title="Set a daily spending goal to start"
                  subtitle="Every day you keep under it plants something here. You can change it any time from Today on Home."
                >
                  <AmountField
                    label="Amount per day"
                    value={goalInput}
                    onChangeText={setGoalInput}
                    placeholder="e.g. 800"
                  />
                  {goalError && <Text style={styles.goalError}>{goalError}</Text>}
                  <PrimaryButton
                    title={goalSaving ? 'Saving…' : 'Start growing'}
                    onPress={startGoal}
                    disabled={goalSaving}
                  />
                </EmptyState>
              ) : (
                <>
                  <Glass radius={24} tone="strong" style={styles.streakSummary}>
                    <View style={styles.summaryHead}>
                      <SuuIllustration size={16} pose={streakToday > 0 ? 'default' : 'sleepy'} />
                      <Text style={styles.streakValue}>
                        {streakToday > 0 ? `${streakToday}-day streak` : 'No streak yet'}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Change daily goal"
                        style={styles.editGoal}
                        onPress={() => setEditingGoal(true)}
                      >
                        <Text style={styles.editGoalText}>Edit goal</Text>
                      </Pressable>
                    </View>
                    {todaySpend?.private === hideAmounts ? (
                      <>
                        <View style={styles.todayTrack}>
                          <View
                            style={[
                              styles.todayFill,
                              {
                                width: `${Math.min(100, (todaySpentMinor / dailyGoalMinor) * 100)}%`,
                                backgroundColor:
                                  todaySpentMinor > dailyGoalMinor
                                    ? theme.colors.expense
                                    : shade(secondary, 46),
                              },
                            ]}
                          />
                        </View>
                        <View style={styles.todayLine}>
                          <Text style={styles.todayFigure}>
                            {todaySpentMinor <= dailyGoalMinor
                              ? `${formatMoney(dailyGoalMinor - todaySpentMinor)} left today`
                              : `${formatMoney(todaySpentMinor - dailyGoalMinor)} over today’s goal`}
                          </Text>
                          <Text style={styles.summaryGoal}>Goal {formatMoney(dailyGoalMinor)} a day</Text>
                        </View>
                      </>
                    ) : (
                      <Text style={styles.summaryGoal}>Daily goal · under {formatMoney(dailyGoalMinor)}</Text>
                    )}
                    <Text style={styles.introHint}>
                      {hideAmounts ? 'Sensitive spending excluded from the amount above. ' : ''}Today’s result
                      can change until the day ends.
                    </Text>
                  </Glass>
                  <Glass radius={28} tone="strong" style={styles.bedCard}>
                    <View style={styles.bed}>
                      {potDays.map((point) => {
                        const isToday = point.date === today;
                        const stage = stageForStreak(point.streakDays);
                        const label = isToday
                          ? 'Today'
                          : parseLocalIsoDate(point.date).toLocaleDateString(undefined, { weekday: 'short' });
                        return (
                          <View key={point.date} style={[styles.pot, isToday && styles.potToday]}>
                            <View style={styles.plantSlot}>
                              <GardenPlant
                                stage={stage}
                                size={isToday ? 48 : 40}
                                animKey={isToday ? `garden:${point.date}` : undefined}
                              />
                            </View>
                            <View style={styles.soil} />
                            <Text style={[styles.dayLabel, isToday && styles.dayLabelToday]}>{label}</Text>
                          </View>
                        );
                      })}
                    </View>
                    <View style={styles.note}>
                      <Text style={styles.noteText}>
                        <Text style={styles.noteLabel}>Suu says</Text> · {noteFor(stageToday, streakToday)}
                      </Text>
                      <View style={styles.legend}>
                        {LEGEND_STAGES.map((stage) => (
                          <View key={stage} style={styles.legendItem}>
                            <GardenPlant stage={stage} size={24} decorative />
                            <Text style={styles.legendLabel}>{stageLabel(stage)}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  </Glass>

                  <GardenMonthCard month={month} today={today} />
                </>
              )}
            </ScrollView>
            <SkyHeader
              title="Suu’s garden"
              showBack
              hideUser
              wallpaper
              collapse={collapse}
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
