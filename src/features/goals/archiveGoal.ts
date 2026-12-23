import { showAlert } from '@/components/AppDialog';
import type { SavingsGoal } from '@/types';

/** Asks before a goal is archived, saying what happens to its money. `release` gives reserved money back. */
export function askArchiveGoal(goal: SavingsGoal, release: boolean, archive: (release: boolean) => void) {
  showAlert(
    'Archive this goal?',
    goal.reservesAccount
      ? release
        ? 'Release its reserved money and archive this goal. The account balance stays unchanged.'
        : 'Archive this goal and keep its money reserved. It stays unavailable to other goals until released.'
      : goal.tracksAccount
        ? 'Automatic tracking stops. Archived progress shows zero. Your account balance stays unchanged. Unarchiving resumes tracking the available balance.'
        : 'It disappears from the active list, but its saved amount stays exactly as it is. You can unarchive it later.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Archive', style: 'destructive', onPress: () => archive(release) },
    ]
  );
}

/** For a reached goal: one with reserved money is asked what to do with it. */
export function askArchiveReached(goal: SavingsGoal, archive: (release: boolean) => void) {
  if (!goal.reservesAccount) return askArchiveGoal(goal, false, archive);
  showAlert(
    'Archive this goal?',
    'Its money is still reserved. Release it for other things, or keep it reserved. The account balance stays unchanged.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Keep reserved', onPress: () => archive(false) },
      { text: 'Release and archive', style: 'destructive', onPress: () => archive(true) },
    ]
  );
}
