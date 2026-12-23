import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { SCREEN } from '@/components/screenStyles';
import { TILE_GAP } from '@/components/tileStyles';
import type { GoalFlow } from '@/db/goalHistory';
import { tileRows } from '@/features/budgets/budgetForecast';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import type { Account, SavingsGoal } from '@/types';
import { GoalTile } from './GoalTile';

/**
 * The goals as one tight block: the ones that need money first, two to a row, then the rest three to a row. Larger
 * text or a narrow phone gets fewer to a row, and an odd one out takes the full width.
 */
export function GoalGrid({
  needs,
  rest,
  accounts,
  flows,
  short,
  onOpen,
  onContribute,
}: {
  needs: SavingsGoal[];
  rest: SavingsGoal[];
  accounts: ReadonlyMap<string, Account>;
  flows: ReadonlyMap<string, GoalFlow>;
  /** The accounts (by id) holding less than is reserved in them. */
  short: ReadonlySet<string>;
  onOpen: (goal: SavingsGoal) => void;
  onContribute: (goal: SavingsGoal) => void;
}) {
  const stacked = useStacked();
  const { fontScale } = useWindowDimensions();
  const columns = fontScale > 1.6 ? 1 : stacked ? 2 : 3;
  const odd = needs.length % 2;
  const needRows = stacked
    ? needs.map((g) => [g])
    : [...(odd ? [[needs[0]]] : []), ...tileRows(needs.slice(odd), 2)];
  const row = (goals: SavingsGoal[], big: boolean) => (
    <View key={goals[0].id} style={styles.row}>
      {goals.map((goal) => (
        <GoalTile
          key={goal.id}
          goal={goal}
          big={big}
          account={accounts.get(goal.linkedAccountId ?? '')}
          flow={flows.get(goal.id)}
          short={!!goal.reservesAccount && short.has(goal.linkedAccountId ?? '')}
          onOpen={onOpen}
          onContribute={onContribute}
        />
      ))}
    </View>
  );
  return (
    <View style={styles.block}>
      {needRows.map((goals) => row(goals, true))}
      {tileRows(rest, columns).map((goals) => row(goals, false))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    block: { gap: TILE_GAP, marginHorizontal: SCREEN.gutter },
    row: { flexDirection: 'row', gap: TILE_GAP },
  })
);
