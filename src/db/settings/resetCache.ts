import { resetBackupSettingsCache } from '../backupSettings';
import { setCurrencyCache } from '../currencyCache';
import { resetDailyGoalCache } from './dailyGoal';
import { resetPersonCache } from './person';
import { resetPrivacyCache } from './privacy';
import { resetAppearanceCache } from './appearance';
import { resetAddEntryCache } from './addEntry';
import { resetSentAlertsCache } from './sentAlerts';

/**
 * Clears every in-memory settings cache so the next read hits the database. Needed after a full restore, which
 * writes the `settings` table directly (bypassing these setters) and would leave caches stale until relaunch.
 */
export function resetSettingsCache(): void {
  setCurrencyCache(null);
  resetBackupSettingsCache();
  resetDailyGoalCache();
  resetPersonCache();
  resetPrivacyCache();
  resetAppearanceCache();
  resetAddEntryCache();
  resetSentAlertsCache();
}
