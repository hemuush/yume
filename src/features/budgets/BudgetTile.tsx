import { memo } from 'react';
import { dayMonth } from '@/lib/dateLabels';
import { formatMoney } from '@/lib/money';
import { categorySentence } from '@/lib/categoryLabel';
import type { BudgetProgress } from '@/db/budgets';
import { budgetForecast, type BudgetForecast } from './budgetForecast';
import { LevelTile } from './LevelTile';
import { useToday } from './useToday';

/** The line under a tile's amount: when it runs out if it is low, else the limit it is out of. */
function forecastNote(f: BudgetForecast, limitMinor: number): string {
  if (f.state === 'low') {
    if (f.nearlyOut) return 'nearly out';
    return f.lastsUntil ? `till ${dayMonth(f.lastsUntil)}` : 'used up';
  }
  return `of ${formatMoney(limitMinor)}`;
}

/** One budget as a tile that empties as it is spent. Over its limit it is a pale red tile with nothing in it. */
export const BudgetTile = memo(function BudgetTile({
  progress,
  big,
  reserve,
  showParent,
  onOpen,
  onMore,
}: {
  progress: BudgetProgress;
  big?: boolean;
  reserve?: number;
  showParent?: boolean;
  onOpen: (id: string) => void;
  onMore: (progress: BudgetProgress) => void;
}) {
  const forecast = budgetForecast(progress, useToday());
  const over = forecast.state === 'over';
  const low = forecast.state === 'low';
  const figure = formatMoney(Math.abs(progress.remainingMinor));
  const note = forecastNote(forecast, progress.effectiveLimitMinor);
  const label = [
    categorySentence(progress.categoryName, progress.parentName),
    `${figure} ${over ? 'over budget' : 'left'}`,
    `${formatMoney(progress.spentMinor)} of ${formatMoney(progress.effectiveLimitMinor)} spent`,
    ...(low ? [note.replace(/^till/, 'lasts till')] : []),
  ].join(', ');
  return (
    <LevelTile
      id={progress.budget.id}
      name={progress.categoryName}
      parent={showParent ? progress.parentName : null}
      icon={progress.categoryIcon}
      color={progress.categoryColor}
      level={forecast.level}
      amount={figure}
      unit={over ? 'over' : 'left'}
      note={note}
      tone={over ? 'over' : low ? 'low' : 'ok'}
      big={big}
      reserve={reserve}
      onPress={() => onOpen(progress.budget.id)}
      onLongPress={() => onMore(progress)}
      label={label}
    />
  );
});
