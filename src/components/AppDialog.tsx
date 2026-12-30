import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { asSentence } from '@/lib/sentence';
import { themedStyles } from '@/theme/themedStyles';
import { useSchemeVersion } from '@/theme/SchemeBoundary';
import { setDialogOpen } from './dialogOpen';

interface DialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

interface Dialog {
  title: string;
  message?: string;
  buttons: DialogButton[];
}

let show: ((d: Dialog) => void) | null = null;
/** The dialog still waiting for an answer. A notice outlives the host, which unmounts while the app is locked. */
let pending: Dialog | null = null;

/** The bin is for what throws something away: archiving, undoing or restoring is red too, but deletes nothing. */
const DELETES = /^(delete|remove|discard)\b/i;

const cancelOf = (d: Dialog) => d.buttons.find((b) => b.style === 'cancel');

/** A dialog replaced before it was answered was not agreed to: whoever waits on it hears Cancel. */
function replacePending(next: Dialog | null) {
  const replaced = pending;
  pending = next;
  if (replaced) cancelOf(replaced)?.onPress?.();
}

function clearPending() {
  pending = null;
}

/**
 * Yume's confirm/notice dialog replacing the system alert; same call as `Alert.alert(title, msg, buttons)`.
 * Shown by the one `AppDialogHost` at the app root; one at a time, a newer dialog replaces an open one. Asked while
 * no host is mounted (the app is locked), it waits and shows once the host is back. When the app locks, an unread
 * notice comes back after the unlock and an unanswered question counts as cancelled.
 */
export function showAlert(title: string, message?: string, buttons?: DialogButton[]): void {
  const next: Dialog = {
    title,
    message: message && asSentence(message),
    buttons: buttons?.length ? buttons : [{ text: 'OK' }],
  };
  if (show) show(next);
  else replacePending(next);
}

export function AppDialogHost() {
  useSchemeVersion();
  const narrow = useStacked('late');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const current = useRef<Dialog | null>(null);
  useEffect(() => {
    const present = (next: Dialog) => {
      current.current = next;
      setDialog(next);
      // Last: a Cancel that asks something itself must end up as the dialog on screen.
      replacePending(next);
    };
    show = present;
    // A notice nobody read before the last host went away (the app locked), or a dialog asked while there was none.
    if (pending) {
      current.current = pending;
      setDialog(pending);
    }
    return () => {
      if (show === present) show = null;
      current.current = null;
      // A question goes with the screen that asked it. Back over Home after an unlock, "Delete this entry?" or
      // "Discard?" would ask about a form that is gone, and its answer would do nothing.
      if (pending && cancelOf(pending)) replacePending(null);
    };
  }, []);
  const shown = !!dialog;
  useEffect(() => {
    setDialogOpen(shown);
    return () => setDialogOpen(false);
  }, [shown]);
  if (!dialog) return null;

  const stacked = dialog.buttons.length > 2 || narrow;
  const deletes = dialog.buttons.some((b) => b.style === 'destructive' && DELETES.test(b.text));
  // Cancel first, so the risky button sits on the right, under the thumb.
  const buttons = [...dialog.buttons].sort(
    (a, b) => Number(b.style === 'cancel') - Number(a.style === 'cancel')
  );
  const close = () => {
    // Consume synchronously: queued taps and callbacks from replaced dialogs must not act twice.
    if (current.current !== dialog) return false;
    current.current = null;
    clearPending();
    setDialog(null);
    return true;
  };
  const press = (b: DialogButton) => {
    if (!close()) return;
    b.onPress?.();
  };
  const cancel = cancelOf(dialog);

  return (
    <ModalSheet
      visible
      onClose={() => (cancel ? press(cancel) : close())}
      variant="center"
      onCard
      scrollable
      showClose={false}
      footer={
        <View style={[styles.buttons, stacked && styles.buttonsStacked]}>
          {buttons.map((b, i) => (
            <PrimaryButton
              key={i}
              title={b.text}
              // Quiet beside another button; the only one ("OK") is the main one, however it is closed.
              variant={
                b.style === 'destructive'
                  ? 'danger'
                  : b.style === 'cancel' && buttons.length > 1
                    ? 'secondary'
                    : 'primary'
              }
              onPress={() => press(b)}
              style={stacked ? undefined : styles.button}
            />
          ))}
        </View>
      }
    >
      <View style={styles.head}>
        {deletes && (
          <View style={styles.icon}>
            <Feather name="trash-2" size={18} color={theme.colors.expense} />
          </View>
        )}
        <View style={styles.headText}>
          <Text style={styles.title} accessibilityRole="header">
            {dialog.title}
          </Text>
          {dialog.message ? <Text style={styles.message}>{dialog.message}</Text> : null}
        </View>
      </View>
    </ModalSheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // The bin sits beside the title, so a delete dialog is no taller than any other.
    head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    headText: { flex: 1, minWidth: 0 },
    icon: {
      width: 38,
      height: 38,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.expenseTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontFamily: theme.font.roundedBold,
      fontSize: 17,
      color: theme.colors.textPrimary,
    },
    message: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
      marginTop: 4,
    },
    buttons: { flexDirection: 'row', gap: 8 },
    buttonsStacked: { flexDirection: 'column-reverse' },
    button: { flex: 1 },
  })
);
