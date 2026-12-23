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
import { goalFigures, lateText } from './goalFigures';
import { GoalPace } from './GoalPace';
import type { GoalFlow } from '@/db/goalHistory';
import { useToday } from '@/features/budgets/useToday';
import { goalLook } from '@/lib/goalLook';
import { goalProgress, percentText } from '@/lib/savingsGoalProgress';
import { formatMoney, formatMaskableMoney } from '@/lib/money';
import { dayMonthYear } from '@/lib/dateLabels';
import { usePrivacy } from '@/theme/PrivacyContext';
import { theme } from '@/constants/theme';
import type { Account, SavingsGoal } from '@/types';
import { themedStyles } from '@/theme/themedStyles';

/** Read first; edit, contribute or transfer only after choosing an action. */
export function GoalOverviewModal({
  goal,
  accounts,
  flow,
  short = false,
  onClose,
  onChanged,
  onMoveMoney,
}: {
  goal: SavingsGoal;
  accounts: Account[];
  /** What went into it lately. */
  flow?: GoalFlow;
  /** Its account holds less than is reserved there. */
  short?: boolean;
  onClose: () => void;
  onChanged: () => void | Promise<void>;
  onMoveMoney: (accountId: string) => void;
}) {
  const [page, setPage] = useState<'overview' | 'edit' | 'contribute'>('overview');
  const { hideAmounts } = usePrivacy();
  const moving = useRef(false);
  const figures = goalFigures(goal, flow, useToday());
  const look = goalLook(goal);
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
          hue={look.color}
          icon={look.icon}
          name={goal.name}
          kicker={
            hideAmounts
              ? `Savings goal · of ${formatMoney(goal.targetAmountMinor)}`
              : done
                ? 'Savings goal'
                : `${percentText(goal.currentAmountMinor, goal.targetAmountMinor)} of ${formatMoney(goal.targetAmountMinor)}`
          }
          saved={formatMaskableMoney(goal.currentAmountMinor, { masked: hideAmounts })}
          fraction={hideAmounts ? 0 : percent / 100}
          toGo={
            hideAmounts ? undefined : done ? { reached: true } : { figure: formatMoney(figures.leftMinor) }
          }
          date={!hideAmounts && goal.targetDate ? dayMonthYear(goal.targetDate) : undefined}
          status={
            hideAmounts
              ? undefined
              : figures.overdue
                ? 'Past its date'
                : lateText(figures.landing) || undefined
          }
          late={figures.late}
          perMonth={
            !hideAmounts && short
              ? `${account?.name ?? 'Its account'} holds less than is set aside there`
              : undefined
          }
        />
        {!hideAmounts && !done && !goal.archived && <GoalPace goal={goal} flow={flow} />}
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
          <Text style={styles.caption}>
            {following
              ? account
                ? goal.otherFollower
                  ? goal.otherFollower + ' tracks this balance. Edit this goal to reserve a separate amount.'
                  : 'Progress tracks the balance left after wishlist and goal reservations. Releasing money adds it back.'
                : 'Edit the goal to choose an available account before moving money.'
              : goal.reservesAccount
                ? 'Manage reserved money without creating a new bank transfer.'
                : 'Adding money updates goal progress; it doesn’t create a bank transfer.'}
          </Text>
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
          flow={flow}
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
