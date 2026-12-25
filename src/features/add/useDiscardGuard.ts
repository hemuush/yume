import { useEffect, useRef, useState } from 'react';
import { useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { showAlert } from '@/components/AppDialog';

/**
 * Leaving a new entry that has something typed asks first. `leave(go)` lifts the guard for one render and then
 * runs `go` — Discard and "Log again" use it. While a write is in progress, wait before leaving.
 * Without `onKeepDraft` there is nowhere to keep this entry, so keeping it is not offered.
 */
export function useDiscardGuard(
  shouldAsk: boolean,
  draft?: { onDiscard: () => Promise<void>; onKeepDraft?: () => Promise<void> },
  busy = false
) {
  const navigation = useNavigation();
  const [leaving, setLeaving] = useState(false);
  const leaveWith = useRef<(() => void) | null>(null);
  const keepDraft = draft?.onKeepDraft;
  const leave = (go: () => void) => {
    leaveWith.current = go;
    setLeaving(true);
  };
  usePreventRemove((busy || shouldAsk) && !leaving, ({ data }) => {
    if (busy) return;
    showAlert(draft ? 'Leave this entry?' : 'Discard this entry?', 'What you’ve entered hasn’t been saved.', [
      { text: 'Keep editing', style: 'cancel' },
      ...(keepDraft
        ? [
            {
              text: 'Keep draft',
              onPress: () => {
                void keepDraft().then(
                  () => leave(() => navigation.dispatch(data.action)),
                  () =>
                    showAlert('Couldn’t keep draft', 'Your entry is still open. Try again before leaving.')
                );
              },
            },
          ]
        : []),
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          if (draft)
            void draft.onDiscard().then(
              () => leave(() => navigation.dispatch(data.action)),
              () => showAlert('Couldn’t discard draft', 'Your entry is still open. Try again.')
            );
          else leave(() => navigation.dispatch(data.action));
        },
      },
    ]);
  });
  useEffect(() => {
    if (!leaving) return;
    leaveWith.current?.();
    leaveWith.current = null;
  }, [leaving]);
  return { leave };
}
