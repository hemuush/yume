import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Text } from '@/components/Text';
import { GoalRing } from '@/components/GoalRing';
import { theme } from '@/constants/theme';
import { formatMoney, formatMaskableMoney } from '@/lib/money';
import { goalProgress } from '@/lib/savingsGoalProgress';
import { dayMonthYear } from '@/lib/dateLabels';
import { toLocalIsoDate } from '@/lib/date';
import { usePrivacy } from '@/theme/PrivacyContext';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/features/home/homeInk';
import type { Account, SavingsGoal } from '@/types';
import { goalPlan, GOAL_PACE_LABEL } from './goalPlan';

/**
 * One goal as a card in the goals grid: a progress ring in the goal's own colour, the name, saved of target, one
 * status chip (the date, or how far behind it is) and an Add money button, which for a followed account moves money
 * into it instead (the only way its progress moves). Savings amounts, the ring and the pace are withheld while
 * amounts are hidden, as on the old rows. Tapping the card opens the goal.
 */
export const GoalTile = memo(function GoalTile({
  goal,
  account,
  color,
  onOpen,
  onContribute,
  fullWidth = false,
}: {
  goal: SavingsGoal;
  account?: Account;
  color: string;
  onOpen: (goal: SavingsGoal) => void;
  onContribute: (goal: SavingsGoal) => void;
  fullWidth?: boolean;
}) {
  const { hideAmounts } = usePrivacy();
  const following = goal.tracksAccount && !!goal.linkedAccountId;
  const blocked = following && !(!!account && !account.archived);
  const { percent, done } = goalProgress(goal.currentAmountMinor, goal.targetAmountMinor);
  const plan = goalPlan(goal, toLocalIsoDate(new Date()));
  const reached = done && !hideAmounts;
  const behind = !hideAmounts && !reached && plan.pace === 'behind';
  const chip = reached
    ? 'Reached'
    : behind
      ? plan.perMonthMinor != null
        ? `${GOAL_PACE_LABEL.behind} · ${formatMoney(plan.perMonthMinor)}/mo`
        : GOAL_PACE_LABEL.behind
      : goal.reservesAccount
        ? `Reserved in ${account?.name ?? 'its account'}`
        : following
          ? `Following ${account?.name ?? 'its account'}`
          : goal.targetDate
            ? `By ${dayMonthYear(goal.targetDate)}`
            : 'No target date';
  const action = following ? 'Move money' : goal.reservesAccount ? 'Manage' : 'Add money';
  const label = `${following ? 'Move money to' : goal.reservesAccount ? 'Manage reservation for' : 'Add money to'} ${goal.name}`;
  const saved = hideAmounts
    ? formatMaskableMoney(goal.currentAmountMinor, { masked: true })
    : formatMoney(goal.currentAmountMinor);
  const target = hideAmounts ? '' : ` of ${formatMoney(goal.targetAmountMinor)}`;
  return (
    <View style={[styles.tile, fullWidth && styles.fullWidth]}>
      <Pressable
        testID="goal-card"
        accessibilityRole="button"
        accessibilityLabel={`${goal.name}. ${hideAmounts ? 'Amounts hidden' : `${saved}${target}`}. ${chip}`}
        onPress={() => onOpen(goal)}
        style={withPressed(styles.details)}
      >
        <View style={[styles.detailsHead, fullWidth && styles.detailsWide]}>
          <GoalRing
            percent={hideAmounts ? 0 : percent}
            color={color}
            size={48}
            label={hideAmounts ? '' : `${Math.round(percent)}%`}
          />
          <View style={styles.copy}>
            <Text style={styles.name}>{goal.name}</Text>
            <Text style={styles.amounts}>
              <Text style={styles.saved}>{saved}</Text>
              {target}
            </Text>
          </View>
        </View>
        <View style={[styles.chip, behind && styles.chipBehind]}>
          <Text style={[styles.chipText, behind && styles.chipBehindText]}>{chip}</Text>
        </View>
      </Pressable>
      {!goal.archived && (
        <Pressable
          disabled={blocked}
          accessibilityState={{ disabled: blocked }}
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => {
            if (blocked) return;
            if (following) router.push(`/add-transaction?type=transfer&toAccountId=${goal.linkedAccountId}`);
            else onContribute(goal);
          }}
          style={withPressed([styles.button, blocked && styles.blocked])}
        >
          <Text style={styles.buttonText}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    tile: {
      flexGrow: 1,
      flexBasis: '47%',
      minWidth: 140,
      gap: 6,
      padding: 12,
      borderRadius: 20,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
    },
    fullWidth: { flexBasis: '100%' },
    details: { flexGrow: 1, gap: 8 },
    detailsHead: { gap: 8 },
    detailsWide: { flexDirection: 'row', alignItems: 'center' },
    copy: { flexShrink: 1, minWidth: 0, gap: 2 },
    name: { fontFamily: theme.font.bodyBold, fontSize: 15, lineHeight: 20, color: theme.colors.textPrimary },
    saved: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    amounts: {
      fontFamily: theme.font.body,
      fontSize: 12.5,
      lineHeight: 17,
      color: theme.colors.textMuted,
      fontVariant: ['tabular-nums'],
    },
    chip: {
      alignSelf: 'flex-start',
      maxWidth: '100%',
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 11,
      backgroundColor: homeInk.chip,
    },
    chipText: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: homeInk.link },
    chipBehind: { backgroundColor: theme.colors.goldTint },
    chipBehindText: { color: theme.colors.warnInk },
    button: {
      minHeight: 44,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: homeInk.chip,
    },
    buttonText: { fontFamily: theme.font.bodyBold, fontSize: 13, textAlign: 'center', color: homeInk.link },
    blocked: { opacity: theme.opacity.disabled },
  })
);
