import type { BulkResult, SkipReason } from '@/db/bulkEntries';

/** Why entries were left alone, said after their count: "2 on a loan", "1 transfer". */
const REASONS: Record<SkipReason, (n: number) => string> = {
  loan: () => 'on a loan',
  person: () => 'in Friends & family',
  refund: () => 'with a tracked refund',
  split: (n) => (n === 1 ? 'part of a split' : 'parts of a split'),
  transfer: (n) => (n === 1 ? 'transfer' : 'transfers'),
  kind: () => 'of the other type (income or spending)',
  currency: () => 'in another currency',
  gone: () => 'already gone',
};

const entries = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;

/** What was skipped and why, or '' when nothing was: "Left as is: 2 on a loan, 1 transfer." */
export function skippedText(skipped: BulkResult['skipped']): string {
  const parts = (Object.keys(REASONS) as SkipReason[])
    .filter((reason) => skipped[reason])
    .map((reason) => `${skipped[reason]} ${REASONS[reason](skipped[reason] ?? 0)}`);
  return parts.length ? `Left as is: ${parts.join(', ')}.` : '';
}

/** The toast after a bulk change: "Moved 12 entries to Food. Left as is: 2 on a loan." */
export function bulkMessage(result: BulkResult, done: (what: string) => string): string {
  const skipped = skippedText(result.skipped);
  return `${done(entries(result.changed))}${skipped ? `. ${skipped}` : ''}`;
}
