import { memo } from 'react';
import { StyleSheet } from 'react-native';
import { router } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { MeterRow } from '@/components/MeterList';
import { ScaleButton } from '@/components/ScaleButton';
import { theme } from '@/constants/theme';
import { homeInk } from '@/features/home/homeInk';
import type { GoalFlow } from '@/db/goalHistory';
import { useToday } from '@/features/budgets/useToday';
import { dayMonthMaybeYear, shortMonthYear } from '@/lib/dateLabels';
import { goalLook } from '@/lib/goalLook';
import { formatMaskableMoney, formatMoney } from '@/lib/money';
import { goalProgress, percentText } from '@/lib/savingsGoalProgress';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';
import type { Account, SavingsGoal } from '@/types';
import { goalFigures, lateText } from './goalFigures';

/**
 * One goal as a row: what is saved against the target, a bar, and one short note (what it needs a month, its date,
 * how late it is, or its account being short), with a + that adds money. A tap opens the goal; holding the row goes
 * straight to adding money. Amounts and the bar are withheld while amounts are hidden.
 */
export const GoalTile = memo(function GoalTile({
  goal,
  account,
  flow,
  short = false,
  divider,
  onOpen,
  onContribute,
}: {
  goal: SavingsGoal;
  account?: Account;
  /** What went into it lately; without it no pace is claimed. */
  flow?: GoalFlow;
  /** Its account holds less than is reserved there. */
  short?: boolean;
  divider?: boolean;
  onOpen: (goal: SavingsGoal) => void;
  onContribute: (goal: SavingsGoal) => void;
}) {
  const { hideAmounts } = usePrivacy();
  const today = useToday();
  const f = goalFigures(goal, flow, today);
  const { icon, color } = goalLook(goal);
  const following = goal.tracksAccount && !!goal.linkedAccountId;
  const blocked = following && (!!goal.otherFollower || !account || account.archived);
  const reached = f.done && !hideAmounts;
  const place = account?.name ?? 'its account';

  let note: string;
  let tone: 'plain' | 'warn' | 'bad' | 'good' = 'plain';
  if (reached) [note, tone] = ['Reached', 'good'];
  else if (blocked && !goal.archived)
    [note, tone] = [
      goal.otherFollower ? `Tracked by ${goal.otherFollower}` : 'Linked account unavailable',
      'warn',
    ];
  else if (short && !hideAmounts) [note, tone] = ['Account short', 'bad'];
  else if (f.overdue && !hideAmounts)
    [note, tone] = [`Was due ${dayMonthMaybeYear(goal.targetDate!)}`, 'warn'];
  else if (f.late && !hideAmounts)
    [note, tone] = [
      f.shareMinor > 0
        ? `${lateText(f.landing)} · ${formatMoney(f.shareMinor)} a month`
        : lateText(f.landing),
      'warn',
    ];
  else if (goal.targetDate && f.shareMinor > 0 && !hideAmounts)
    note = `${formatMoney(f.shareMinor)}/mo · by ${shortMonthYear(goal.targetDate)}`;
  else if (goal.targetDate) note = `By ${shortMonthYear(goal.targetDate)}`;
  else if (following) note = `Following ${place}`;
  else if (goal.reservesAccount) note = `In ${place}`;
  else note = 'No date';

  const act = () => {
    if (blocked) return;
    if (following) {
      const amount = !hideAmounts && f.toAddMinor > 0 ? `&amount=${f.toAddMinor}` : '';
      router.push(
        `/add-transaction?type=transfer&toAccountId=${encodeURIComponent(goal.linkedAccountId!)}${amount}`
      );
    } else onContribute(goal);
  };
  const canAdd = !goal.archived && !f.done && !blocked;
  const verb = following ? 'Move money to' : goal.reservesAccount ? 'Manage reservation for' : 'Add money to';
  const saved = formatMaskableMoney(goal.currentAmountMinor, { masked: hideAmounts });
  const { percent } = goalProgress(goal.currentAmountMinor, goal.targetAmountMinor);
  const share = percentText(goal.currentAmountMinor, goal.targetAmountMinor);
  const said = hideAmounts
    ? 'Amounts hidden'
    : `${saved} of ${formatMoney(goal.targetAmountMinor)}, ${share} saved`;
  const behind = tone === 'warn' || tone === 'bad';

  return (
    <MeterRow
      pressID="goal-card"
      icon={icon}
      color={color}
      name={goal.name}
      value={saved}
      level={hideAmounts ? undefined : percent / 100}
      fill={behind ? theme.colors.warnInk : theme.colors.incomeText}
      sub={note}
      subTone={tone}
      under={hideAmounts ? undefined : `of ${formatMoney(goal.targetAmountMinor)}`}
      divider={divider}
      trailing={
        canAdd && !hideAmounts ? (
          <ScaleButton
            onPress={act}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`${verb} ${goal.name}`}
            accessibilityHint={f.toAddMinor > 0 ? `${formatMoney(f.toAddMinor)} this month` : undefined}
            style={styles.add}
          >
            <Feather name="plus" size={16} color={homeInk.link} />
          </ScaleButton>
        ) : undefined
      }
      label={`${goal.name}. ${said}. ${note}`}
      hint={canAdd ? 'Press and hold to add money' : undefined}
      onPress={() => onOpen(goal)}
      onLongPress={canAdd ? act : undefined}
    />
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    add: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.selected,
    },
  })
);
