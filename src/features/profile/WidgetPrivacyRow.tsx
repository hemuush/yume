import { memo, useState } from 'react';
import { SettingsRow } from '@/components/SettingsRow';
import { showAlert } from '@/components/AppDialog';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { setHideWidgetValues } from '@/db/settings';
import { authenticate } from '@/lib/appLock';
import { useAppLock } from '@/lib/AppLockContext';
import { errorMessage } from '@/lib/errorMessage';
import { refreshAllWidgets } from '@/widgets/notifyWidgets';

/**
 * The "Hide widget details" switch. It writes the setting and then refreshes the widgets; the saving state is this
 * part's own, so it is drawn alone while that runs.
 */
export const WidgetPrivacyRow = memo(function WidgetPrivacyRow({
  value,
  onChanged,
}: {
  /** Null until the setting has been read. */
  value: boolean | null;
  onChanged: (enabled: boolean) => void;
}) {
  const [saving, setSaving] = useState(false);
  const { lockEnabled } = useAppLock();
  const toggle = async (enabled: boolean) => {
    if (saving) return;
    setSaving(true);
    try {
      // With app lock on, showing amounts on the home screen again takes the phone's own unlock, as turning the lock off does.
      if (!enabled && lockEnabled && !(await authenticate().catch(() => false))) return;
      await setHideWidgetValues(enabled);
      onChanged(enabled);
      void refreshAllWidgets();
    } catch (e) {
      showAlert('Couldn’t change widget privacy', errorMessage(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <SettingsRow
      compact
      icon="widgets-outline"
      tone="sky"
      label="Hide widget details"
      sub="Quick Add stays available"
      right={
        <ToggleSwitch
          accessibilityLabel="Hide widget details"
          value={value ?? false}
          disabled={value === null || saving}
          onChange={toggle}
        />
      }
      divider
    />
  );
});
