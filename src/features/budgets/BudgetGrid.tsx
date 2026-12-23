import { MeterCard, MeterHead } from '@/components/MeterList';
import { formatMoney } from '@/lib/money';
import type { BudgetProgress } from '@/db/budgets';
import type { BudgetBoard, ForecastBudget } from './budgetForecast';
import { BudgetTile } from './BudgetTile';

/**
 * The month's budgets in three lists: the ones over their limit, the ones running low and the ones on track, each a
 * card of rows. A budget another one can cover carries "Cover".
 */
export function BudgetGrid({
  board,
  canCover,
  onOpen,
  onMore,
  onCover,
}: {
  board: Pick<BudgetBoard, 'watch' | 'ok'>;
  /** The budgets (by id) another one can cover. */
  canCover: ReadonlySet<string>;
  onOpen: (id: string) => void;
  onMore: (progress: BudgetProgress) => void;
  onCover: (id: string) => void;
}) {
  const over = board.watch.filter((b) => b.forecast.state === 'over');
  const low = board.watch.filter((b) => b.forecast.state !== 'over');
  const nameCounts = new Map<string, number>();
  for (const { progress } of [...board.watch, ...board.ok]) {
    const name = progress.categoryName.toLowerCase();
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }
  const list = (items: ForecastBudget[]) => (
    <MeterCard>
      {items.map(({ progress }, i) => (
        <BudgetTile
          key={progress.budget.id}
          progress={progress}
          divider={i > 0}
          showParent={(nameCounts.get(progress.categoryName.toLowerCase()) ?? 0) > 1}
          cover={canCover.has(progress.budget.id)}
          onOpen={onOpen}
          onMore={onMore}
          onCover={onCover}
        />
      ))}
    </MeterCard>
  );
  const excess = over.reduce((sum, b) => sum - b.progress.remainingMinor, 0);
  return (
    <>
      {over.length > 0 && (
        <>
          <MeterHead
            title="Over"
            note={`${formatMoney(excess)} above ${over.length === 1 ? '1 limit' : `${over.length} limits`}`}
          />
          {list(over)}
        </>
      )}
      {low.length > 0 && (
        <>
          <MeterHead title="Running low" />
          {list(low)}
        </>
      )}
      {board.ok.length > 0 && (
        <>
          <MeterHead title="On track" note="The line is today" />
          {list(board.ok)}
        </>
      )}
    </>
  );
}
