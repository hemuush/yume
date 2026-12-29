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

/** After an edit of a scheduled entry is saved: offers the same change for the ones to come. Never changes them unasked. */
export async function askFutureOnes(...edit: Parameters<typeof findFutureChange>): Promise<void> {
  // The edit is saved either way: not being able to look the schedule up is nothing to report.
  const found = await findFutureChange(...edit).catch(() => null);
  if (!found) return;
  showAlert('Change future ones too?', futureQuestion(found), [
    { text: 'Just this one', style: 'cancel' },
    {
      text: 'Change them',
      onPress: () =>
        void changeFutureOnes(found).then(emitTransactionsChanged, (e) =>
          showAlert('Couldn’t change the schedule', errorMessage(e))
        ),
    },
  ]);
}
