import { GoalHistory } from './GoalHistory';
import { SheetFlow } from '@/components/SheetFlow';
import { useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { GoalHero } from './GoalHero';
import { GoalDetailModal } from './GoalDetailModal';
import { ContributeModal } from './ContributeModal';
import { goalPlan, GOAL_PACE_LABEL } from './goalPlan';
import { goalProgress, percentText } from '@/lib/savingsGoalProgress';
import { toLocalIsoDate } from '@/lib/date';
import { formatMoney, formatMaskableMoney } from '@/lib/money';
import { dayMonthYear } from '@/lib/dateLabels';
import { useAccent } from '@/theme/AccentContext';
import { usePrivacy } from '@/theme/PrivacyContext';
import { theme } from '@/constants/theme';
import type { Account, SavingsGoal } from '@/types';
import { themedStyles } from '@/theme/themedStyles';

/** Read first; edit, contribute or transfer only after choosing an action. */
export function GoalOverviewModal({
  goal,
  accounts,
  onClose,
  onChanged,
  onMoveMoney,
}: {
  goal: SavingsGoal;
  accounts: Account[];
  onClose: () => void;
  onChanged: () => void | Promise<void>;
  onMoveMoney: (accountId: string) => void;
}) {
  const [page, setPage] = useState<'overview' | 'edit' | 'contribute'>('overview');
  const { hideAmounts } = usePrivacy();
  const { secondary } = useAccent();
  const moving = useRef(false);
  const plan = goalPlan(goal, toLocalIsoDate(new Date()));
  const { done, percent } = goalProgress(goal.currentAmountMinor, goal.targetAmountMinor);
  const following = goal.tracksAccount;
  const account = accounts.find((a) => a.id === goal.linkedAccountId && !a.archived);
  const changed = async () => {
    setPage('overview');
    await onChanged();
  };
  return (
    <SheetFlow>
      <ModalSheet
        flowPage
        visible={page === 'overview'}
        title="Goal overview"
        onClose={onClose}
        footer={
          <View style={styles.actions}>
            <View style={styles.edit}>
              <PrimaryButton title="Edit goal" variant="secondary" onPress={() => setPage('edit')} />
            </View>
            {!goal.archived && (
              <View style={styles.main}>
                <PrimaryButton
                  title={following ? 'Move money' : goal.reservesAccount ? 'Reserve / release' : 'Add money'}
                  disabled={following && (!account || !!goal.otherFollower)}
                  onPress={() => {
                    if (following) {
                      if (account && !goal.otherFollower && !moving.current) {
                        moving.current = true;
                        onMoveMoney(account.id);
                      }
                    } else setPage('contribute');
                  }}
                />
              </View>
            )}
          </View>
        }
      >
        <GoalHero
          hue={done && !hideAmounts ? theme.colors.flatLime : secondary}
          icon={done && !hideAmounts ? 'flag-checkered' : 'piggy-bank-outline'}
          name={goal.name}
          kicker={
            hideAmounts
              ? `Savings goal · of ${formatMoney(goal.targetAmountMinor)}`
              : done
                ? 'Savings goal'
                : `Savings goal · ${percentText(goal.currentAmountMinor, goal.targetAmountMinor)} of ${formatMoney(goal.targetAmountMinor)}`
          }
          saved={formatMaskableMoney(goal.currentAmountMinor, { masked: hideAmounts })}
          fraction={hideAmounts ? 0 : percent / 100}
          toGo={hideAmounts ? undefined : done ? { reached: true } : { figure: formatMoney(plan.toGoMinor) }}
          date={!hideAmounts && goal.targetDate ? dayMonthYear(goal.targetDate) : undefined}
          status={
            hideAmounts || goal.archived
              ? undefined
              : plan.pastDue
                ? 'Past target date'
                : plan.pace
                  ? GOAL_PACE_LABEL[plan.pace]
                  : undefined
          }
          perMonth={
            !hideAmounts && !goal.archived && plan.perMonthMinor != null
              ? `${formatMoney(plan.perMonthMinor)} a month to ${plan.pace === 'behind' ? 'catch up' : 'stay on track'}`
              : undefined
          }
        />
        <View style={styles.note}>
          <Text style={styles.caption}>
            {following
              ? 'Following account'
              : goal.reservesAccount
                ? 'Reserved from account'
                : 'Progress added by hand'}
          </Text>
          {(goal.linkedAccountId || following) && (
            <Text style={styles.account}>{account?.name ?? 'Linked account unavailable'}</Text>
          )}
          {following && (
            <Text style={styles.caption}>
              {account
                ? goal.otherFollower
                  ? `${goal.otherFollower} already follows this balance. Edit the goal to reserve a separate amount.`
                  : 'Counts what’s left after goal and wishlist reservations.'
                : 'Edit the goal to choose another account.'}
            </Text>
          )}
        </View>
        <GoalHistory
          key={`${goal.id}:${goal.currentAmountMinor}:${goal.reservedAmountMinor}`}
          goalId={goal.id}
          refreshToken={goal}
        />
        {!hideAmounts && goal.letterRevealed && goal.noteToSelf && (
          <View style={styles.note}>
            <Text style={styles.caption}>Why you started this</Text>
            <Text style={styles.caption}>{goal.noteToSelf}</Text>
          </View>
        )}
      </ModalSheet>
      {page === 'edit' && (
        <GoalDetailModal
          goal={goal}
          accounts={accounts}
          backLabel="Back to goal overview"
          onClose={() => setPage('overview')}
          onChanged={changed}
          onRefresh={onChanged}
        />
      )}
      {page === 'contribute' && (
        <ContributeModal
          goal={goal}
          backLabel="Back to goal overview"
          onClose={() => setPage('overview')}
          onContributed={changed}
        />
      )}
    </SheetFlow>
  );
}
const styles = themedStyles(() =>
  StyleSheet.create({
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    edit: { flexGrow: 1, flexBasis: 100 },
    main: { flexGrow: 1.6, flexBasis: 160 },
    note: { paddingHorizontal: 2, paddingVertical: 8, gap: 4, marginBottom: 6 },
    caption: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
    account: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
  })
);
