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
import { ProgressRule } from '@/features/shared/ProgressRule';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GAP, ROW_GLYPH, ROW_TEXT } from '@/components/rowMetrics';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { useStacked } from '@/hooks/useStacked';
import { usePrivacy } from '@/theme/PrivacyContext';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import type { Account, SavingsGoal } from '@/types';
import { goalPlan, GOAL_PACE_LABEL } from './goalPlan';

/**
 * One goal as a row: its name and status (where the money sits, the date, or Behind in amber), the share and the
 * monthly pace, with what is saved of the target at the end and a round button (Add money, or for a followed account
 * Move money, the only way its progress moves). The bar under it is its progress, with a coral tick where even saving
 * would be today for a dated goal. Savings amounts, the progress and the share are withheld while amounts are hidden.
 * Tapping the row opens the goal.
 */
export const GoalTile = memo(function GoalTile({
  goal,
  account,
  onOpen,
  onContribute,
}: {
  goal: SavingsGoal;
  account?: Account;
  onOpen: (goal: SavingsGoal) => void;
  onContribute: (goal: SavingsGoal) => void;
}) {
  const { hideAmounts } = usePrivacy();
  const following = goal.tracksAccount && !!goal.linkedAccountId;
  const blocked = following && (!!goal.otherFollower || !account || account.archived);
  const { percent, done } = goalProgress(goal.currentAmountMinor, goal.targetAmountMinor);
  const stacked = useStacked();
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
  const tone = reached ? theme.colors.incomeText : behind ? theme.colors.warnInk : undefined;
  const badge = reached ? 'good' : behind ? 'warn' : 'plain';
  const label = `${following ? 'Move money to' : goal.reservesAccount ? 'Manage reservation for' : 'Add money to'} ${goal.name}`;
  const saved = hideAmounts
    ? formatMaskableMoney(goal.currentAmountMinor, { masked: true })
    : formatMoney(goal.currentAmountMinor);
  const target = hideAmounts ? '' : `of ${formatMoney(goal.targetAmountMinor)}`;
  const showAction = !goal.archived && !reached;
  return (
    <Animated.View layout={ROW_LAYOUT} exiting={ROW_EXIT} needsOffscreenAlphaCompositing>
      <ChangedGlow
        id={`goal:${goal.id}`}
        signature={`${goal.currentAmountMinor}|${goal.targetAmountMinor}|${goal.name}|${goal.targetDate}`}
        createdAt={goal.createdAt}
      />
      <View style={styles.row}>
        <Pressable
          testID="goal-card"
          accessibilityRole="button"
          accessibilityLabel={`${goal.name}. ${hideAmounts ? 'Amounts hidden' : `${saved} ${target}`}. ${spoken}`}
          onPress={() => onOpen(goal)}
          style={withPressed(styles.details)}
        >
          <IconBadge tone={badge}>
            <MaterialCommunityIcons
              accessible={false}
              name={reached ? 'check' : 'bullseye-arrow'}
              size={ROW_GLYPH}
              color={badgeInk(badge)}
            />
          </IconBadge>
          <View style={[styles.columns, stacked && styles.columnsStacked]}>
            <View style={styles.names}>
              <Text style={styles.name} numberOfLines={2}>
                {goal.name}
              </Text>
              <Text style={[styles.status, !!tone && styles.statusStrong, !!tone && { color: tone }]}>
                {status}
              </Text>
              {(!hideAmounts || guidance) && (
                <View style={styles.guide}>
                  {!hideAmounts && (
                    <Text style={[styles.status, !!tone && { color: tone }]}>
                      {percentText(goal.currentAmountMinor, goal.targetAmountMinor)}
                    </Text>
                  )}
                  {!hideAmounts && !!guidance && <Text style={styles.status}>·</Text>}
                  {!!guidance && (
                    <Text style={[styles.status, (behind || blocked) && styles.warn]}>{guidance}</Text>
                  )}
                </View>
              )}
            </View>
            <View style={[styles.amounts, stacked && styles.amountsStacked]}>
              <Text style={[styles.saved, !!tone && { color: tone }]} numberOfLines={1} adjustsFontSizeToFit>
                {saved}
              </Text>
              {!!target && (
                <Text style={styles.status} numberOfLines={1} adjustsFontSizeToFit>
                  {target}
                </Text>
              )}
            </View>
          </View>
        </Pressable>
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
                color={theme.colors.link}
              />
            </View>
          </Pressable>
        )}
      </View>
      {hideAmounts ? (
        <View style={styles.plainRule} />
      ) : (
        <ProgressRule
          animKey={`goal-tile:${goal.id}`}
          pct={percent}
          color={tone}
          today={
            // Not in a plan's first days: at the very start of the bar the mark says nothing.
            !reached && !goal.archived && plan.expectedShare != null && plan.expectedShare > 0.02
              ? plan.expectedShare * 100
              : undefined
          }
          style={styles.rule}
        />
      )}
    </Animated.View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center' },
    details: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      columnGap: ROW_GAP,
      minHeight: 48,
      paddingTop: theme.space.row,
      paddingBottom: 9,
    },
    columns: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    columnsStacked: { flexDirection: 'column', gap: 4 },
    names: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    status: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    statusStrong: { fontFamily: theme.font.bodyMedium },
    warn: { color: theme.colors.warnInk },
    guide: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 4 },
    amounts: { flexShrink: 0, maxWidth: '50%', alignItems: 'flex-end' },
    amountsStacked: { maxWidth: '100%', alignItems: 'flex-start' },
    saved: {
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    // The disc is 36 wide and ends where the figures do; the target reaches past it on the left.
    button: { width: 48, minHeight: 48, alignItems: 'flex-end', justifyContent: 'center' },
    buttonDisc: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: theme.colors.primaryTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    blocked: { opacity: theme.opacity.disabled },
    rule: { marginLeft: ROW_TEXT, marginBottom: 14 },
    plainRule: { height: 1, marginLeft: ROW_TEXT, backgroundColor: theme.colors.divider },
  })
);
