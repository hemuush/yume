import { showAlert } from '@/components/AppDialog';
import { changeFutureOnes, findFutureChange, type FutureChange } from '@/db/entryRule';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { errorMessage } from '@/lib/errorMessage';

/** "Rent is still scheduled with the old amount." No figure is named: amounts may be hidden. */
export function futureQuestion({ name, change }: Pick<FutureChange, 'name' | 'change'>): string {
  const account = change.accountId !== undefined || change.toAccountId !== undefined;
  const old =
    change.amountMinor === undefined ? 'old account' : account ? 'old amount and account' : 'old amount';
  return `${name} is still scheduled with the ${old}.`;
}

/**
 * After an edit of a scheduled entry is saved: offers the same change for the ones to come. Never changes them unasked.
 * Hands back what undoing the edit runs too: the schedule goes back if it was changed here, else nothing happens.
 */
export async function askFutureOnes(
  ...edit: Parameters<typeof findFutureChange>
): Promise<() => Promise<void>> {
  let changed: Promise<(() => Promise<void>) | void> | null = null;
  const putBack = async () => (await changed)?.();
  // The edit is saved either way: not being able to look the schedule up is nothing to report.
  const found = await findFutureChange(...edit).catch(() => null);
  if (!found) return putBack;
  showAlert('Change future ones too?', futureQuestion(found), [
    { text: 'Just this one', style: 'cancel' },
    {
      text: 'Change them',
      onPress: () => {
        changed = changeFutureOnes(found).then(
          (undo) => {
            emitTransactionsChanged();
            return undo;
          },
          (e) => showAlert('Couldn’t change the schedule', errorMessage(e))
        );
      },
    },
  ]);
  return putBack;
}
