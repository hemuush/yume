import { theme } from '@/constants/theme';
import type { CashFlowPoint, NetWorthPoint, TrendPoint } from '@/db/reports';
import { roundedMinor } from '@/lib/round';
import { reportMoney as money } from './reportMoney';
import type { KeptSummary } from './reportsInsights';
import { displayedKept } from './reportsInsights';
import type { ReportTopProps, TopFact } from './ReportTop';

/** What a report card says; the chart it may hold is given where it is drawn. */
export type TopCard = Omit<ReportTopProps, 'children'>;

const signed = (minor: number) => (minor < 0 ? '−' : '') + money(Math.abs(minor));
const ink = (minor: number) => (minor < 0 ? theme.colors.expenseText : theme.colors.incomeText);

/** "₹3,130 more", coloured by whether that is welcome; null when nothing moved. */
const moved = (diffMinor: number, moreIsGood: boolean): TopCard['change'] =>
  diffMinor === 0
    ? null
    : {
        text: `${money(Math.abs(diffMinor))} ${diffMinor > 0 ? 'more' : 'less'}`,
        good: diffMinor > 0 === moreIsGood,
      };

/** Overview: what was spent, against the period before, and where the income stands. */
export function overviewTop({
  income,
  spent,
  due,
  left,
  beforeMinor,
  against,
  inProgress,
  waiting,
}: {
  income: number;
  spent: number;
  due: number;
  /** Income less the spending and the bills due; negative when they come to more. */
  left: number;
  beforeMinor: number;
  /** "1 Nov to 22 Nov" */
  against: string;
  inProgress: boolean;
  /** The bills are still being read: what is left is not known yet. */
  waiting: boolean;
}): TopCard {
  const before = roundedMinor(beforeMinor);
  const compared = before > 0;
  const facts: TopFact[] = [];
  if (income > 0) {
    facts.push({ label: 'Income', value: money(income) });
    if (due > 0) facts.push({ label: 'Bills due', value: money(due), dot: theme.colors.slice.due });
    if (waiting) facts.push({ label: 'Left of income', value: '…', dot: theme.colors.slice.saved });
    else if (left < 0)
      facts.push({ label: 'Over income', value: money(-left), color: theme.colors.expenseText });
    else
      facts.push({
        label: inProgress ? 'Left of income' : 'Kept',
        value: money(left),
        color: theme.colors.incomeText,
        dot: theme.colors.slice.saved,
      });
  } else if (due > 0) facts.push({ label: 'Bills due', value: money(due), dot: theme.colors.slice.due });
  return {
    label: inProgress ? 'Spent so far' : 'Spent',
    figure: money(spent),
    change: compared ? moved(spent - before, false) : null,
    line: compared ? `${spent === before ? 'The same as' : 'than'} ${against}` : null,
    parts:
      income > 0 || due > 0
        ? [
            { key: 'spent', weight: spent, color: theme.colors.link },
            { key: 'due', weight: due, color: theme.colors.slice.due },
            { key: 'left', weight: Math.max(0, left), color: theme.colors.slice.saved },
          ]
        : [],
    facts,
  };
}

/** History, Spending: where a running month is heading, or the usual month, with the highest and lowest. */
export function spendingTop({
  trend,
  usualMinor,
  estimateMinor,
  spentMinor,
  running,
  periodName,
  nowMonth,
}: {
  trend: TrendPoint[];
  usualMinor: number | null;
  /** The running month's spending by its end; null when there is no estimate. */
  estimateMinor: number | null;
  spentMinor: number;
  running: boolean;
  periodName: string;
  /** This month, "2026-12". */
  nowMonth: string;
}): TopCard {
  const lastI = trend.findLastIndex((p) => p.recorded !== false);
  const isLive = (p: TrendPoint, i: number) => (p.month ? p.month === nowMonth : running && i === lastI);
  const done = trend.filter((p, i) => p.recorded !== false && !isLive(p, i));
  const high = done.length > 0 ? done.reduce((a, b) => (b.totalMinor > a.totalMinor ? b : a)) : null;
  const low = done.length > 0 ? done.reduce((a, b) => (b.totalMinor < a.totalMinor ? b : a)) : null;
  const usual = usualMinor == null ? null : roundedMinor(usualMinor);
  const heading = running && estimateMinor != null && estimateMinor > 0 ? roundedMinor(estimateMinor) : null;
  const spent = roundedMinor(spentMinor);
  const facts: TopFact[] = [];
  if (running && (heading != null || usual != null))
    facts.push({ label: 'Spent so far', value: money(spent) });
  if (high) facts.push({ label: `Highest · ${high.label}`, value: money(roundedMinor(high.totalMinor)) });
  if (low && low !== high)
    facts.push({ label: `Lowest · ${low.label}`, value: money(roundedMinor(low.totalMinor)) });
  if (heading != null)
    return {
      label: `${periodName} is heading for about`,
      figure: money(heading),
      change: usual == null ? null : moved(heading - usual, false),
      line: usual == null ? null : `${heading === usual ? 'The same as' : 'than'} your usual ${money(usual)}`,
      facts,
    };
  if (usual != null) return { label: 'Spent in a usual month', figure: money(usual), facts };
  return { label: running ? 'Spent so far' : `Spent in ${periodName}`, figure: money(spent), facts };
}

/** History, Cash flow: what a usual month keeps, with the best and the lowest. */
export function cashFlowTop(
  points: CashFlowPoint[],
  kept: KeptSummary | null,
  nowMonth: string,
  /** The last month is still going. */
  running: boolean
): TopCard {
  const last = points.findLast((p) => p.recorded !== false);
  const live = last && (last.month ? last.month === nowMonth : running) ? last : undefined;
  const facts: TopFact[] = [];
  if (kept) {
    const done = points.filter(
      (p) => p !== live && p.recorded !== false && (p.incomeMinor > 0 || p.expenseMinor > 0)
    );
    const best = done.find((p) => p.label === kept.best.label);
    const low = done.reduce<CashFlowPoint | undefined>(
      (a, b) => (!a || displayedKept(b) < displayedKept(a) ? b : a),
      undefined
    );
    for (const [word, p] of [
      ['Best', best],
      ['Lowest', low === best ? undefined : low],
    ] as const)
      if (p)
        facts.push({
          label: `${word} · ${p.label}`,
          value: signed(displayedKept(p)),
          color: ink(displayedKept(p)),
        });
    if (live) facts.push({ label: `${live.label} so far`, value: signed(displayedKept(live)) });
    return {
      label: 'Kept in a usual month',
      figure: signed(roundedMinor(kept.avgKeptMinor)),
      line: `${kept.inBlack} of the last ${kept.months} months ended with money left.`,
      facts,
    };
  }
  const amount = last ? displayedKept(last) : 0;
  return {
    label: `${amount < 0 ? 'Overspent' : 'Kept'} in ${last?.label ?? 'this period'}${live ? ' so far' : ''}`,
    figure: money(Math.abs(amount)),
  };
}

/** History, Net worth: what it is, and how far it moved over the months drawn. */
export function netWorthTop(trend: NetWorthPoint[], nowMonth: string): TopCard {
  const points = trend.filter((p) => p.recorded !== false);
  if (points.length === 0) return { label: 'Net worth', figure: '—' };
  const worth = (p: NetWorthPoint) => roundedMinor(p.netWorthMinor);
  const first = points[0];
  const last = points[points.length - 1];
  const before = points.length > 1 ? points[points.length - 2] : null;
  const top = points.reduce((a, b) => (b.netWorthMinor > a.netWorthMinor ? b : a));
  const step = before ? worth(last) - worth(before) : 0;
  const facts: TopFact[] = [];
  if (first !== last) facts.push({ label: `End of ${first.label}`, value: signed(worth(first)) });
  if (top !== last && top !== first)
    facts.push({ label: `Highest · ${top.label}`, value: signed(worth(top)) });
  if (before && before !== first)
    facts.push({
      label: `Since ${before.label}`,
      value: (step > 0 ? '+' : '') + signed(step),
      color: step === 0 ? undefined : ink(step),
    });
  return {
    label: !last.month || last.month === nowMonth ? 'Net worth now' : `Net worth · ${last.label}`,
    figure: signed(worth(last)),
    change: first === last ? null : moved(worth(last) - worth(first), true),
    line:
      first === last
        ? null
        : `${worth(last) === worth(first) ? 'The same as' : 'than'} at the end of ${first.label}`,
    facts,
  };
}
