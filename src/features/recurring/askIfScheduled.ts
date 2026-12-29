import { showAlert } from '@/components/AppDialog';
import { findDueRule, type DueRule } from '@/db/dueRule';
import { dayMonthMaybeYear } from '@/lib/dateLabels';
import type { Staged, StagedTx } from '@/types/entry';

type Entry = Parameters<typeof findDueRule>[0] & { isRefund?: boolean };

/** "It is due 3 Jan. Say yes and the schedule moves on to 3 Feb, so it isn’t recorded twice." */
export function scheduledQuestion(due: DueRule): { title: string; message: string } {
  return {
    title: `Is this your ${due.name}?`,
    message: `It’s scheduled for ${dayMonthMaybeYear(due.dueDate)}. Say yes and the schedule ${
      due.nextDate ? `moves on to ${dayMonthMaybeYear(due.nextDate)}` : 'ends here'
    }, so it isn’t recorded twice.`,
  };
}

/**
 * Asks whether an entry being saved is a scheduled payment due about now. The schedule it is, or null for a separate
 * entry (or no such schedule). The schedule only moves on when the entry is saved with this answer.
 */
export async function askIfScheduled(
  entry: Entry,
  asked: ReadonlySet<string> = new Set()
): Promise<DueRule | null> {
  if (entry.isRefund) return null;
  // Not being able to look it up must not stop the save.
  const due = await findDueRule(entry).catch(() => null);
  if (!due || asked.has(due.ruleId)) return null;
  const { title, message } = scheduledQuestion(due);
  return new Promise((resolve) =>
    showAlert(title, message, [
      { text: 'No, separate', style: 'cancel', onPress: () => resolve(null) },
      { text: 'Yes, it is', onPress: () => resolve(due) },
    ])
  );
}

/** `rows` with the schedules the person said they are; each schedule is asked about once. */
export async function askWhichAreScheduled(rows: Staged[]): Promise<Staged[]> {
  const asked = new Set<string>();
  const out: Staged[] = [];
  for (const r of rows) {
    const due: DueRule | null = r.kind === 'transaction' ? await askIfScheduled(r as StagedTx, asked) : null;
    if (due) asked.add(due.ruleId);
    out.push(due ? { ...(r as StagedTx), settles: { ruleId: due.ruleId, dueDate: due.dueDate } } : r);
  }
  return out;
}
