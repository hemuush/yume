import { ScaleButton } from '@/components/ScaleButton';
import { Collapsible } from '@/components/Collapsible';
import { memo, useState } from 'react';
import type { NotificationPrefs } from '@/db/settings';
import { View, StyleSheet, Linking } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { SCREEN } from '@/components/screenStyles';
import { haptics } from '@/lib/haptics';
import { NotificationDeliveryStatus } from '@/lib/notifications';
import { theme } from '@/constants/theme';
import { errorMessage } from '@/lib/errorMessage';
import { showAlert } from '@/components/AppDialog';
import { SettingsRow } from '@/components/SettingsRow';
import { ListCard } from '@/components/SummaryCard';
import { themedStyles } from '@/theme/themedStyles';
import { FoldChevron } from '@/components/FoldChevron';

/** What the check can do: send a test now or in a minute, or plan the reminders again. */
export type DeliveryAction = 'now' | 'scheduled' | 'rebuild';

/** The phone's battery optimisation list, else Yume's own settings page. */
const openBatterySettings = async () => {
  try {
    await Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS');
  } catch {
    await Linking.openSettings().catch((e) => showAlert('Phone settings', errorMessage(e)));
  }
};

/**
 * Whether reminders will reach the phone, in one line with a dot; opened, why they may not and the ways to test and fix
 * them.
 */
export const DeliveryCheck = memo(function DeliveryCheck({
  prefs,
  delivery,
  error,
  scheduleFailed,
  busy,
  onCheckAgain,
  onAction,
}: {
  prefs: NotificationPrefs;
  /** Null until the phone has answered. */
  delivery: NotificationDeliveryStatus | null;
  error: string | null;
  /** The last plan of reminders could not be made. */
  scheduleFailed: boolean;
  busy: boolean;
  onCheckAgain: () => void;
  onAction: (action: DeliveryAction) => void;
}) {
  const [open, setOpen] = useState(false);
  const [warm, setWarm] = useState(false);
  const noTimes = !prefs.morningEnabled && !prefs.eveningEnabled;
  // Morning alone has nothing to send on a day nothing is due, so zero scheduled is then the right answer.
  const idleMorning =
    !!delivery && delivery.scheduledCount === 0 && prefs.morningEnabled && !prefs.eveningEnabled;
  const deliveryOk =
    !error &&
    !scheduleFailed &&
    !!delivery &&
    delivery.permitted &&
    !delivery.channelBlocked &&
    !noTimes &&
    (delivery.scheduledCount > 0 || idleMorning);
  const deliveryTitle = error
    ? 'Couldn’t check notifications'
    : !delivery
      ? 'Checking…'
      : !delivery.permitted
        ? 'Phone permission is off'
        : delivery.channelBlocked
          ? 'Yume reminders category is off'
          : noTimes
            ? 'Reminder times are off'
            : scheduleFailed
              ? 'Reminders need rebuilding'
              : delivery.scheduledCount === 0
                ? idleMorning
                  ? 'Nothing due right now'
                  : 'Nothing scheduled'
                : 'Ready to notify';
  const deliverySub = error
    ? 'Try checking again'
    : !delivery
      ? 'Tap for details'
      : delivery.permitted && !delivery.channelBlocked
        ? `${delivery.scheduledCount} ${delivery.scheduledCount === 1 ? 'reminder' : 'reminders'} scheduled`
        : 'Tap to see how to fix it';
  return (
    <ListCard style={styles.statusCard}>
      <ScaleButton
        onPressIn={() => setWarm(true)}
        onPress={() => {
          haptics.tap();
          setOpen((v) => !v);
        }}
        style={styles.troubleRow}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="Delivery check"
        accessibilityValue={{ text: `${deliveryTitle}, ${deliverySub}` }}
      >
        <View style={styles.live}>
          <Feather
            name={
              deliveryOk
                ? 'check'
                : !delivery && !error
                  ? 'clock'
                  : delivery && !delivery.permitted
                    ? 'lock'
                    : 'alert-circle'
            }
            size={18}
            color={
              deliveryOk
                ? theme.colors.incomeText
                : !delivery && !error
                  ? theme.colors.textMuted
                  : theme.colors.expenseText
            }
          />
        </View>
        <View style={styles.troubleCopy}>
          <Text style={styles.troubleLabel}>{deliveryTitle}</Text>
          <Text style={styles.deliveryHint}>{deliverySub}</Text>
        </View>
        <FoldChevron open={open} size={16} color={theme.colors.textSecondary} />
      </ScaleButton>
      <Collapsible open={open} warm={warm} estimate={200}>
        {() => (
          <View>
            <Text style={[styles.deliveryHint, styles.deliveryNote]}>
              {error ??
                'Daily reminders are planned 14 days ahead, payments 90, and renewed when you open Yume. Android may deliver them late.'}
            </Text>
            {delivery?.permitted &&
              !delivery.channelBlocked &&
              typeof delivery.morningCount === 'number' &&
              typeof delivery.eveningCount === 'number' && (
                <Text style={[styles.deliveryHint, styles.deliveryNote]}>
                  Morning: {prefs.morningEnabled ? `${delivery.morningCount} scheduled` : 'Off'} · Evening:{' '}
                  {prefs.eveningEnabled ? `${delivery.eveningCount} scheduled` : 'Off'}
                </Text>
              )}
            {error && (
              <SettingsRow
                compact
                icon="refresh"
                tone="sky"
                label="Check again"
                divider
                onPress={onCheckAgain}
              />
            )}
            <SettingsRow
              compact
              icon="bell-ring-outline"
              tone="sky"
              label="Test notification"
              sub="Sends one now"
              divider
              dimmed={busy}
              onPress={() => onAction('now')}
            />
            <SettingsRow
              compact
              icon="timer-outline"
              tone="sky"
              label="Test scheduled delivery"
              sub="Arrives in about a minute"
              divider
              dimmed={busy}
              onPress={() => onAction('scheduled')}
            />
            <SettingsRow
              compact
              icon="calendar-refresh-outline"
              tone="sky"
              label="Rebuild reminders"
              sub="Plans them all again from today"
              divider
              dimmed={busy}
              onPress={() => onAction('rebuild')}
            />
            <SettingsRow
              compact
              icon="battery-heart-variant"
              tone="sky"
              label="Battery settings"
              sub="Xiaomi, Oppo, Vivo, Samsung: set Yume to unrestricted"
              divider
              onPress={() => void openBatterySettings()}
            />
          </View>
        )}
      </Collapsible>
    </ListCard>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    statusCard: { marginHorizontal: SCREEN.gutter, marginTop: 16 },
    deliveryNote: { paddingBottom: 8 },
    live: { width: 30, alignItems: 'center' },
    troubleRow: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    troubleCopy: { flex: 1, minWidth: 0 },
    troubleLabel: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    deliveryHint: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
      marginTop: 1,
    },
  })
);
