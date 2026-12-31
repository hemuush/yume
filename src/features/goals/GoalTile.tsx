import { ChangedGlow } from '@/components/ChangedGlow';
import Animated from 'react-native-reanimated';
import { ROW_EXIT, ROW_LAYOUT } from '@/lib/animation';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { pushOnce } from '@/lib/pushOnce';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { formatMoney, formatMaskableMoney } from '@/lib/money';
import { goalProgress, percentText } from '@/lib/savingsGoalProgress';
import { dayMonthYear } from '@/lib/dateLabels';
import { useToday } from '@/hooks/useToday';
import { GrowFill } from '@/components/GrowFill';
import { usePrivacy } from '@/theme/PrivacyContext';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/theme/ink';
import type { Account, SavingsGoal } from '@/types';
import { goalPlan, GOAL_PACE_LABEL } from './goalPlan';

/**
 * One goal as a tile in the goals grid: its name with a round button in the corner (Add money, or for a followed
 * account Move money, the only way its progress moves; a tick once it is reached), the share saved in bold with one
 * status word beside it (the date, or Behind in amber), a slim bar (with a mark where even saving would be today, for a dated goal), and saved of target. Savings amounts, the bar and
 * the share are withheld while amounts are hidden. Tapping the tile opens the goal.
 */
export const GoalTile = memo(function GoalTile({
  goal,
  account,
  onOpen,
  onContribute,
  fullWidth = false,
}: {
  goal: SavingsGoal;
  account?: Account;
  onOpen: (goal: SavingsGoal) => void;
  onContribute: (goal: SavingsGoal) => void;
  fullWidth?: boolean;
}) {
  const { hideAmounts } = usePrivacy();
  const following = goal.tracksAccount && !!goal.linkedAccountId;
  const blocked = following && (!!goal.otherFollower || !account || account.archived);
  const { percent, done } = goalProgress(goal.currentAmountMinor, goal.targetAmountMinor);
  const today = useToday();
  const plan = goalPlan(goal, today);
  const reached = done && !hideAmounts;
  // An archived goal is not being saved for, so it is never called behind.
  const behind = !hideAmounts && !goal.archived && !reached && plan.pace === 'behind';
  const status = reached
    ? 'Reached'
    : behind
      ? plan.pastDue
        ? 'Past target date'
        : GOAL_PACE_LABEL.behind
      : goal.reservesAccount
        ? `Reserved in ${account?.name ?? 'its account'}`
        : following
          ? `Following ${account?.name ?? 'its account'}`
          : goal.targetDate
            ? `By ${dayMonthYear(goal.targetDate)}`
            : 'No target date';
  const guidance =
    blocked && !goal.archived && !reached
      ? goal.otherFollower
        ? 'Balance tracked by ' + goal.otherFollower
        : 'Linked account unavailable'
      : hideAmounts || goal.archived || reached
        ? null
        : plan.pastDue
          ? `${formatMoney(plan.toGoMinor)} left`
          : goal.targetDate === today
            ? `${formatMoney(plan.toGoMinor)} left, due today`
            : plan.perMonthMinor != null
              ? // The status above reads Behind where the date would be, so the date is said here.
                `${formatMoney(plan.perMonthMinor)} a month${
                  behind && goal.targetDate ? ` to catch up by ${dayMonthYear(goal.targetDate)}` : ''
                }`
              : null;
  const spoken = guidance ? `${status}, ${guidance}` : status;
  const tone = reached ? theme.colors.incomeText : behind ? theme.colors.warnInk : theme.colors.slice.saved;
  const label = `${following ? 'Move money to' : goal.reservesAccount ? 'Manage reservation for' : 'Add money to'} ${goal.name}`;
  const saved = hideAmounts
    ? formatMaskableMoney(goal.currentAmountMinor, { masked: true })
    : formatMoney(goal.currentAmountMinor);
  const target = hideAmounts ? '' : ` of ${formatMoney(goal.targetAmountMinor)}`;
  const showAction = !goal.archived && !reached;
  return (
    <Animated.View
      layout={ROW_LAYOUT}
      exiting={ROW_EXIT}
      needsOffscreenAlphaCompositing
      style={[styles.tile, fullWidth && styles.fullWidth, reached && styles.tileDone]}
    >
      <ChangedGlow
        id={`goal:${goal.id}`}
        signature={`${goal.currentAmountMinor}|${goal.targetAmountMinor}|${goal.name}|${goal.targetDate}`}
        createdAt={goal.createdAt}
        radius={theme.radius.xl}
      />
      <Pressable
        testID="goal-card"
        accessibilityRole="button"
        accessibilityLabel={`${goal.name}. ${hideAmounts ? 'Amounts hidden' : `${saved}${target}`}. ${spoken}`}
        onPress={() => onOpen(goal)}
        style={withPressed(styles.details)}
      >
        <Text style={[styles.name, (showAction || reached) && styles.nameClear]} numberOfLines={2}>
          {goal.name}
        </Text>
        <View>
          <View style={styles.shareRow}>
            {!hideAmounts && (
              <Text style={[styles.share, { color: reached || behind ? tone : theme.colors.textPrimary }]}>
                {percentText(goal.currentAmountMinor, goal.targetAmountMinor)}
              </Text>
            )}
            <Text style={[styles.status, behind && styles.statusBehind, reached && styles.statusDone]}>
              {status}
            </Text>
          </View>
          {!hideAmounts && (
            <View style={[styles.track, reached && styles.trackDone]}>
              <GrowFill
                animKey={`goal-tile:${goal.id}`}
                pct={percent}
                style={[styles.fill, { backgroundColor: tone }]}
              />
              {!reached && !goal.archived && plan.expectedShare != null && (
                <View style={[styles.today, { left: `${plan.expectedShare * 100}%` }]} />
              )}
            </View>
          )}
          <Text style={styles.amounts}>
            {saved}
            {target}
          </Text>
          {guidance && (
            <Text style={[styles.guidance, (behind || blocked) && styles.statusBehind]}>{guidance}</Text>
          )}
        </View>
      </Pressable>
      {reached && (
        <View style={styles.tick} accessible={false} importantForAccessibility="no-hide-descendants">
          <Feather name="check" size={15} color={theme.colors.home.surface} />
        </View>
      )}
      {showAction && (
        <Pressable
          disabled={blocked}
          accessibilityState={{ disabled: blocked }}
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => {
            if (blocked) return;
            if (following) pushOnce(`/add-transaction?type=transfer&toAccountId=${goal.linkedAccountId}`);
            else onContribute(goal);
          }}
          style={withPressed([styles.button, blocked && styles.blocked])}
        >
          <View style={styles.buttonDisc}>
            <Feather
              name={following ? 'arrow-right' : goal.reservesAccount ? 'sliders' : 'plus'}
              size={16}
              color={homeInk.link}
            />
          </View>
        </Pressable>
      )}
    </Animated.View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    tile: {
      flexGrow: 1,
      flexBasis: '47%',
      minWidth: 140,
      minHeight: 128,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
      ...theme.shadow.card,
    },
    tileDone: { backgroundColor: theme.colors.incomeTint },
    fullWidth: { flexBasis: '100%' },
    details: { flexGrow: 1, justifyContent: 'space-between', gap: 7, padding: 12 },
    name: { fontFamily: theme.font.bodyBold, fontSize: 15, lineHeight: 19, color: theme.colors.textPrimary },
    // Room for the corner button, which is 30 dp wide at 11 dp from the edge.
    nameClear: { paddingRight: 34 },
    shareRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 },
    share: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      letterSpacing: -0.4,
      fontVariant: ['tabular-nums'],
    },
    status: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    statusBehind: { fontFamily: theme.font.bodyBold, color: theme.colors.warnInk },
    statusDone: { fontFamily: theme.font.bodyBold, color: theme.colors.incomeText },
    track: { height: 6, borderRadius: 3, marginTop: 7, marginBottom: 6, backgroundColor: homeInk.rest },
    trackDone: { backgroundColor: theme.colors.incomeTint },
    fill: { height: 6, borderRadius: 3 },
    today: {
      position: 'absolute',
      top: -2,
      width: 2,
      height: 10,
      borderRadius: 1,
      backgroundColor: homeInk.text,
      opacity: 0.45,
    },
    guidance: {
      marginTop: 4,
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.textSecondary,
    },
    amounts: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    tick: {
      position: 'absolute',
      top: 11,
      right: 11,
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.incomeText,
    },
    button: {
      position: 'absolute',
      top: 4,
      right: 4,
      width: theme.accessibility.minTouchTarget,
      height: theme.accessibility.minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonDisc: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: homeInk.chip,
    },
    blocked: { opacity: theme.opacity.disabled },
  })
);
