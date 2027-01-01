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
import { usePrivacy } from '@/theme/PrivacyContext';
import { theme } from '@/constants/theme';
import { accountIcon } from '@/lib/account';
import { HomeMark } from '@/features/home/HomeMark';
import { screenStyles } from '@/components/screenStyles';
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
          reached={done && !hideAmounts}
          name={goal.name}
          kicker={
            hideAmounts
              ? 'Savings goal'
              : done
                ? 'Target reached'
                : `${percentText(goal.currentAmountMinor, goal.targetAmountMinor)} of ${formatMoney(goal.targetAmountMinor)}`
          }
          saved={formatMaskableMoney(goal.currentAmountMinor, { masked: hideAmounts })}
          fraction={hideAmounts ? 0 : percent / 100}
          toGo={hideAmounts || done ? undefined : formatMoney(plan.toGoMinor)}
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
              ? formatMoney(plan.perMonthMinor)
              : undefined
          }
        />
        <View style={[screenStyles.card, screenStyles.cardInSheet]}>
          <View style={screenStyles.row}>
            <HomeMark name={account ? accountIcon(account.type, account.investment) : 'pencil-outline'} />
            <View style={screenStyles.mid}>
              <Text style={screenStyles.title}>
                {goal.linkedAccountId || following
                  ? (account?.name ?? 'Linked account unavailable')
                  : 'Progress added by hand'}
              </Text>
              {(goal.linkedAccountId || following) && (
                <Text style={screenStyles.sub}>
                  {following
                    ? 'Following account'
                    : goal.reservesAccount
                      ? 'Reserved from account'
                      : 'Progress added by hand'}
                </Text>
              )}
              {following && (
                <Text style={screenStyles.sub}>
                  {account
                    ? goal.otherFollower
                      ? `${goal.otherFollower} already follows this balance. Edit the goal to reserve a separate amount.`
                      : 'Counts what’s left after goal and wishlist reservations.'
                    : 'Edit the goal to choose another account.'}
                </Text>
              )}
            </View>
          </View>
        </View>
        <GoalHistory
          key={`${goal.id}:${goal.currentAmountMinor}:${goal.reservedAmountMinor}`}
          goalId={goal.id}
          refreshToken={goal}
        />
        {!hideAmounts && goal.letterRevealed && goal.noteToSelf && (
          <View style={[screenStyles.card, screenStyles.cardInSheet, styles.letter]}>
            <Text style={styles.caption}>Why you started this</Text>
            <Text style={styles.letterText}>{goal.noteToSelf}</Text>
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
    letter: { marginTop: 16, paddingVertical: 14, rowGap: 4 },
    caption: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
    letterText: {
      fontFamily: theme.font.body,
      fontSize: 15,
      lineHeight: 21,
      color: theme.colors.textPrimary,
    },
  })
);
