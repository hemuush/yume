import { MeterCard, MeterHead } from '@/components/MeterList';
import type { GoalFlow } from '@/db/goalHistory';
import type { Account, SavingsGoal } from '@/types';
import { GoalTile } from './GoalTile';

/** The goals as two lists of rows: the ones that need money now first, then the rest. */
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
  const list = (goals: SavingsGoal[]) => (
    <MeterCard>
      {goals.map((goal, i) => (
        <GoalTile
          key={goal.id}
          goal={goal}
          divider={i > 0}
          account={accounts.get(goal.linkedAccountId ?? '')}
          flow={flows.get(goal.id)}
          short={!!goal.reservesAccount && short.has(goal.linkedAccountId ?? '')}
          onOpen={onOpen}
          onContribute={onContribute}
        />
      ))}
    </MeterCard>
  );
  return (
    <>
      {needs.length > 0 && (
        <>
          <MeterHead title="Due now" note={needs.length === 1 ? '1 goal' : `${needs.length} goals`} />
          {list(needs)}
          {rest.length > 0 && <MeterHead title="Saving" />}
        </>
      )}
      {rest.length > 0 && list(rest)}
    </>
  );
}
