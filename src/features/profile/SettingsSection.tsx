import { useCallback, useRef, useState } from 'react';
import { Appear } from '@/components/Appear';
import { Text } from '@/components/Text';
import { useFocusEffect } from 'expo-router';
import { pushOnce } from '@/lib/pushOnce';
import {
  getHideWidgetValues,
  getDefaultCurrency,
  setDefaultCurrency,
  getNotificationPrefs,
  getLastLocalBackupResult,
  NotificationPrefs,
} from '@/db/settings';
import { getTidyUpReport, tidyUpCount } from '@/db/tidyUp';
import { countDeletedEntries } from '@/db/recentlyDeleted';
import { authenticate, isDeviceSecured } from '@/lib/appLock';
import { useAppLock } from '@/lib/AppLockContext';
import { usePrivacy } from '@/theme/PrivacyContext';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { SettingsRow } from '@/components/SettingsRow';
import { MovingRow } from '@/components/MovingRow';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useAppearance } from '@/theme/AppearanceContext';
import { Section } from '@/components/Section';
import { ListCard } from '@/components/SummaryCard';
import { styles } from './profile.styles';
import { errorMessage } from '@/lib/errorMessage';
import { AboutYume } from './AboutYume';
import { AddStyleSetting } from './AddStyleSetting';
import { ColourModeSetting } from './ColourModeSetting';
import { CurrencySetting } from './CurrencySetting';
import { ManageTiles } from './ManageTiles';
import { SettingsSafety } from './SettingsSafety';
import { WidgetPrivacyRow } from './WidgetPrivacyRow';
import { useStableCallback } from '@/hooks/useStableCallback';
import { showAlert } from '@/components/AppDialog';

/** "today" / "yesterday" / "N days ago" — deliberately coarse, no hours/minutes. */
export function daysAgoLabel(iso: string, now: Date = new Date()): string {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(new Date(iso))) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}

const STALE_BACKUP_MS = 7 * 86400000;

/** Undefined means a failed read; null remains a legitimate saved setting (for example, no daily goal). */
async function orUnavailable<T>(read: () => Promise<T>): Promise<T | undefined> {
  try {
    return await read();
  } catch {
    return undefined;
  }
}

/** Every on/off notification setting, in one place so the "N of M on" summary can't drift from the real list. */
const ALERT_KEYS = [
  'morningEnabled',
  'eveningEnabled',
  'overspendAlerts',
  'billAlerts',
  'suuCheckins',
  'recurringAlerts',
  'refundAlerts',
] as const satisfies readonly (keyof NotificationPrefs)[];

/**
 * Settings: the backup card, the privacy switches, the places it leads to as tiles, then how the app looks and behaves.
 */
export function SettingsSection() {
  const { preference: colourMode, setPreference: setColourMode } = useAppearance();
  const { lockEnabled, setLockEnabled } = useAppLock();
  const { hideAmounts, toggleHideAmounts } = usePrivacy();
  const [hideWidgets, setHideWidgets] = useState<boolean | null>(null);
  const [currency, setCurrency] = useState('INR');
  // How many things Tidy up has to look at — null until checked.
  const [tidyCount, setTidyCount] = useState<number | null>(null);
  // How many entries are waiting in Recently deleted — null until counted.
  const [deletedCount, setDeletedCount] = useState<number | null>(null);

  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs | null>(null);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  // A failed last attempt used to fall through to "Never backed up" — wrong
  // either way (there may well be older backups), and it hid the failure.
  const [lastBackupFailed, setLastBackupFailed] = useState(false);
  // A backup a week old or more is worth a nudge: losing the phone then loses a week of entries. Worked out when it is read,
  // not on every render.
  const [backupStale, setBackupStale] = useState(false);
  // The backup note waits for the first read, so it doesn't flash on every visit.
  const [backupLoaded, setBackupLoaded] = useState(false);
  const [currencyLoaded, setCurrencyLoaded] = useState(false);
  const [readFailed, setReadFailed] = useState(false);

  // The reads are independent, so run them together, each with its own fallback: one failing read leaves
  // that row on its last known value instead of blanking the whole screen.
  const request = useRef(0);
  const load = useCallback(async () => {
    const id = ++request.current;
    const [cur, tidy, deleted, prefs, lastBackup, widgets] = await Promise.all([
      orUnavailable(() => getDefaultCurrency()),
      orUnavailable(async () => tidyUpCount(await getTidyUpReport())),
      orUnavailable(() => countDeletedEntries()),
      orUnavailable(() => getNotificationPrefs()),
      orUnavailable(() => getLastLocalBackupResult()),
      orUnavailable(() => getHideWidgetValues()),
    ]);
    if (id !== request.current) return;
    setReadFailed([cur, tidy, deleted, prefs, lastBackup, widgets].some((value) => value === undefined));
    if (widgets !== undefined) setHideWidgets(widgets);
    if (cur !== undefined) {
      setCurrency(cur);
      setCurrencyLoaded(true);
    }
    if (tidy !== undefined) setTidyCount(tidy);
    if (deleted !== undefined) setDeletedCount(deleted);
    if (prefs !== undefined) setNotifPrefs(prefs);
    if (lastBackup !== undefined) {
      setLastBackupAt(lastBackup?.ok ? lastBackup.at : null);
      setLastBackupFailed(lastBackup?.ok === false);
      setBackupStale(!!lastBackup?.ok && Date.now() - new Date(lastBackup.at).getTime() > STALE_BACKUP_MS);
      setBackupLoaded(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        request.current += 1;
      };
    }, [load])
  );

  const onSelectCurrency = useStableCallback(async (code: string) => {
    const previous = currency;
    setCurrency(code);
    try {
      await setDefaultCurrency(code);
    } catch (e) {
      // A failed write would leave the screen showing the new currency while formatMoney() still reads the
      // old cached one: a silent mismatch.
      setCurrency(previous);
      showAlert('Couldn’t change currency', errorMessage(e));
    }
  });

  const onToggleLock = async (enabled: boolean) => {
    try {
      if (enabled) {
        const secured = await isDeviceSecured();
        if (!secured) {
          showAlert(
            'No screen lock found',
            'Set up a fingerprint, face unlock, or PIN/pattern in your phone’s own settings first. Yume locks using whatever your phone is already secured with.'
          );
          return;
        }
      } else {
        // Turning the lock off takes the phone's own unlock, so whoever holds an open phone can't just switch it off.
        try {
          if (!(await authenticate())) return;
        } catch {
          return;
        }
      }
      setLockEnabled(enabled);
    } catch (e) {
      showAlert('Couldn’t check the device lock', errorMessage(e));
    }
  };

  const alertsOn = notifPrefs ? ALERT_KEYS.filter((k) => notifPrefs[k]).length : null;
  const backupOk = !!lastBackupAt && !lastBackupFailed && !backupStale;
  const backupSub = !backupLoaded
    ? readFailed
      ? 'Backup status unavailable'
      : 'Checking backup status…'
    : lastBackupFailed
      ? 'Last backup failed · tap to check'
      : lastBackupAt
        ? `Last backup ${daysAgoLabel(lastBackupAt)}${backupStale ? ' · back up soon' : ''}`
        : 'Never backed up';

  return (
    <>
      {readFailed && (
        <Appear style={styles.errorBanner}>
          <Text style={styles.errorTitle}>Some settings couldn’t be read</Text>
          <Text style={styles.errorDetail}>
            Previously loaded values are kept. Retry to check the latest settings.
          </Text>
          <PrimaryButton title="Retry" variant="secondary" compact onPress={() => void load()} />
        </Appear>
      )}
      <SettingsSafety
        backupLoaded={backupLoaded}
        attention={!backupOk}
        failed={lastBackupFailed}
        sub={backupSub}
      />
      <Section compact title="Privacy">
        <ListCard style={styles.settingsCard}>
          <SettingsRow
            compact
            icon="fingerprint"
            tone="sky"
            label="App lock"
            sub="Fingerprint, face or PIN"
            right={<ToggleSwitch accessibilityLabel="App lock" value={lockEnabled} onChange={onToggleLock} />}
          />
          <SettingsRow
            compact
            icon="eye-off-outline"
            tone="sky"
            label="Hide amounts"
            sub="Savings and investments"
            right={
              <ToggleSwitch
                accessibilityLabel="Hide savings and investment amounts"
                value={hideAmounts}
                onChange={toggleHideAmounts}
              />
            }
            divider
          />
          <WidgetPrivacyRow value={hideWidgets} onChanged={setHideWidgets} />
        </ListCard>
      </Section>

      <Section compact title="Manage">
        <ManageTiles
          tiles={[
            {
              label: 'Notifications',
              sub: alertsOn == null ? 'Morning and evening' : `${alertsOn} of ${ALERT_KEYS.length} on`,
              icon: 'bell-outline',
              tone: 'lavender',
              onPress: () => pushOnce('/notification-settings'),
            },
            {
              label: 'Backup & restore',
              sub: 'Save or bring back',
              icon: 'folder-outline',
              tone: 'mint',
              onPress: () => pushOnce('/backup'),
            },
            {
              label: 'Recently deleted',
              sub: !deletedCount
                ? 'Kept for 30 days'
                : `${deletedCount} ${deletedCount === 1 ? 'entry' : 'entries'}`,
              icon: 'delete-restore',
              tone: 'coral',
              onPress: () => pushOnce('/recently-deleted'),
            },
            {
              label: 'Tidy up',
              sub:
                tidyCount == null
                  ? 'Repeats and old balances'
                  : tidyCount === 0
                    ? 'All tidy'
                    : `${tidyCount} thing${tidyCount === 1 ? '' : 's'} to check`,
              alert: !!tidyCount,
              icon: 'broom',
              tone: 'gold',
              onPress: () => pushOnce('/tidy-up'),
            },
          ]}
        />
      </Section>

      <Section compact title="Look and feel">
        <ListCard style={styles.settingsCard}>
          <ColourModeSetting
            value={colourMode}
            onChange={(next) => {
              void setColourMode(next);
            }}
          />
          <CurrencySetting currency={currency} loaded={currencyLoaded} onSelect={onSelectCurrency} />
          <MovingRow>
            <AddStyleSetting />
          </MovingRow>
        </ListCard>
      </Section>

      <AboutYume />
    </>
  );
}
