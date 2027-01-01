import { showAlert } from '@/components/AppDialog';
import { getKeepDueOffer, type KeepDueOffer } from '@/db/keepDue';
import { dayMonthMaybeYear } from '@/lib/dateLabels';

export function keepDueQuestion(offer: KeepDueOffer): { title: string; message: string; skip: string } {
  const monthly = offer.frequency === 'monthly' && offer.intervalCount === 1;
  return {
    title: 'Delete this entry?',
    message: `It’s your ${offer.name} for ${dayMonthMaybeYear(offer.dueDate)}. Skip it and ${
      offer.nextDate ? `the next one stays ${dayMonthMaybeYear(offer.nextDate)}` : 'the schedule stays ended'
    }. Keep it due to record it again`,
    skip: monthly ? 'Skip this month' : 'Skip this one',
  };
}

/**
 * For an entry a schedule recorded: asks whether that run is skipped or still due. Null when there is no run to bring
 * back, so the usual delete applies. 'cancelled' when the question is put away: nothing is to be deleted.
 */
export async function askKeepDue(entryId: string): Promise<'skip' | 'keep' | 'cancelled' | null> {
  // Not being able to look it up must not stop the delete.
  const offer = await getKeepDueOffer(entryId).catch(() => null);
  if (!offer) return null;
  const { title, message, skip } = keepDueQuestion(offer);
  return new Promise((resolve) =>
    showAlert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve('cancelled') },
      { text: skip, style: 'destructive', onPress: () => resolve('skip') },
      { text: 'Keep it due', onPress: () => resolve('keep') },
    ])
  );
}
