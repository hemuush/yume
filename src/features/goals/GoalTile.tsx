import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { ScaleButton } from '@/components/ScaleButton';
import { Text } from '@/components/Text';
import { tileStyles as t } from '@/components/tileStyles';
import { theme } from '@/constants/theme';
import type { GoalFlow } from '@/db/goalHistory';
import { LevelFill } from '@/features/budgets/LevelFill';
import { emptyFill } from '@/features/budgets/LevelTile';
import { useToday } from '@/features/budgets/useToday';
import { blockFill, categoryTone } from '@/lib/categoryTone';
import { dayMonthMaybeYear, shortMonthYear } from '@/lib/dateLabels';
import { goalLook } from '@/lib/goalLook';
import { formatMaskableMoney, formatMoney } from '@/lib/money';
import { goalProgress, percentText } from '@/lib/savingsGoalProgress';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';
import type { Account, SavingsGoal } from '@/types';
import { goalFigures, lateText } from './goalFigures';

/**
 * One goal as a tile whose colour rises as money goes in: its icon and the share saved on top, then its name, what is
 * left and one short note (its date, how late it is, or its account being short). `big` is one that still needs money
 * this month, or whose date has passed: it carries a button with this month's amount. A tap opens the goal; holding
 * the tile goes straight to adding money. Amounts, the share and the level are withheld while amounts are hidden.
 */
export const GoalTile = memo(function GoalTile({
  goal,
  account,
  flow,
  short = false,
  big = false,
  onOpen,
  onContribute,
}: {
  goal: SavingsGoal;
  account?: Account;
  /** What went into it lately; without it no pace is claimed. */
  flow?: GoalFlow;
  /** Its account holds less than is reserved there. */
  short?: boolean;
  big?: boolean;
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
  else if (f.late && !hideAmounts) [note, tone] = [lateText(f.landing), 'warn'];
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
  const chip = big && canAdd && !hideAmounts;
  const verb = following ? 'Move money to' : goal.reservesAccount ? 'Manage reservation for' : 'Add money to';
  const saved = formatMaskableMoney(goal.currentAmountMinor, { masked: hideAmounts });
  const { percent } = goalProgress(goal.currentAmountMinor, goal.targetAmountMinor);
  const share = percentText(goal.currentAmountMinor, goal.targetAmountMinor);
  const amount = hideAmounts || reached ? saved : formatMoney(f.leftMinor);
  const suffix = hideAmounts ? '' : reached ? ' saved' : ' left';
  const said = hideAmounts
    ? 'Amounts hidden'
    : `${saved} of ${formatMoney(goal.targetAmountMinor)}, ${share} saved`;
  const glyph = categoryTone(color)?.glyph ?? theme.colors.ink;
  const noteStyle = tone === 'plain' ? null : styles[tone];

  return (
    <View style={styles.slot}>
      <ScaleButton
        testID="goal-card"
        onPress={() => onOpen(goal)}
        onLongPress={canAdd ? act : undefined}
        accessibilityRole="button"
        accessibilityLabel={`${goal.name}. ${said}. ${note}`}
        accessibilityHint={canAdd ? 'Press and hold to add money' : undefined}
        style={[t.tile, { backgroundColor: emptyFill(color) }]}
      >
        {!hideAmounts && percent > 0 && (
          <LevelFill
            animKey={`goal-level:${goal.id}`}
            level={percent / 100}
            color={blockFill(color) ?? theme.colors.home.control}
          />
        )}
        <View style={t.top}>
          <CategoryGlyph name={icon} size={18} color={glyph} />
          {big && (
            <Text style={[t.name, t.nameBig]} numberOfLines={1}>
              {goal.name}
            </Text>
          )}
          {!hideAmounts && <Text style={t.figure}>{share}</Text>}
        </View>
        <View>
          {!big && (
            <Text style={t.name} numberOfLines={2}>
              {goal.name}
            </Text>
          )}
          <Text style={[t.amount, big && t.amountBig]} numberOfLines={1} adjustsFontSizeToFit>
            {amount}
            {!!suffix && <Text style={t.suffix}>{suffix}</Text>}
          </Text>
          <Text style={[t.note, noteStyle, chip && styles.noteClear]} numberOfLines={1} adjustsFontSizeToFit>
            {note}
          </Text>
        </View>
      </ScaleButton>
      {chip && (
        <ScaleButton
          onPress={act}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`${verb} ${goal.name}`}
          accessibilityHint={f.toAddMinor > 0 ? `${formatMoney(f.toAddMinor)} this month` : undefined}
          style={t.chip}
        >
          <Text style={t.chipText}>{f.toAddMinor > 0 ? `+ ${formatMoney(f.toAddMinor)}` : '+ Add'}</Text>
        </ScaleButton>
      )}
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    slot: { flex: 1, minWidth: 0 },
    // The button's own line: as high as it is, and clear of it.
    noteClear: { marginTop: 5, marginBottom: 5, paddingRight: 72 },
    warn: { fontFamily: theme.font.bodyBold, color: theme.colors.warnInk },
    bad: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText },
    good: { fontFamily: theme.font.bodyBold, color: theme.colors.incomeText },
  })
);
