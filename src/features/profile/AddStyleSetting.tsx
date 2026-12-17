import { useEffect, useState } from 'react';
import { SettingsRow } from '@/components/SettingsRow';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { showAlert } from '@/components/AppDialog';
import { getAddStyle, setAddStyle, type AddStyle } from '@/db/settings';
import { errorMessage } from '@/lib/errorMessage';

/**
 * How the + button adds an entry: the form (amount pad and pickers on one screen), or a chat where Suu asks one thing
 * at a time, in the form's order, and the answer is a tap on a card. Both save the same way, and each screen has a
 * link to the other, so this only sets which one + opens first.
 */
export function AddStyleSetting() {
  const [style, setStyle] = useState<AddStyle | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (failed) return;
    let live = true;
    getAddStyle()
      .then((value) => live && setStyle(value))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [failed]);
  return (
    <SettingsRow
      compact
      icon="message-text-outline"
      tone="coral"
      label="Add by chat"
      divider
      onPress={failed ? () => setFailed(false) : undefined}
      sub={
        failed
          ? 'Couldn’t load your choice. Tap to retry.'
          : style === null
            ? 'Loading your choice…'
            : style === 'chat'
              ? 'Suu asks one thing at a time. You tap your answer.'
              : 'Off: one screen with the amount pad and pickers.'
      }
      right={
        style !== null && (
          <ToggleSwitch
            disabled={saving}
            accessibilityLabel="Add by chat"
            value={style === 'chat'}
            onChange={(on) => {
              if (saving) return;
              setSaving(true);
              const before = style;
              const next: AddStyle = on ? 'chat' : 'form';
              setStyle(next);
              setAddStyle(next)
                .catch((e) => {
                  setStyle(before);
                  showAlert('Couldn’t save', errorMessage(e));
                })
                .finally(() => setSaving(false));
            }}
          />
        )
      }
    />
  );
}
