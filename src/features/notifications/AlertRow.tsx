import { memo } from 'react';
import { SettingsRow } from '@/components/SettingsRow';
import { ToggleSwitch } from '@/components/ToggleSwitch';

/** The on/off notification settings listed as rows. */
export type AlertKey = 'billAlerts' | 'overspendAlerts' | 'recurringAlerts' | 'refundAlerts' | 'suuCheckins';

const ROWS: Record<AlertKey, { icon: string; label: string; sub: string }> = {
  billAlerts: {
    icon: 'credit-card-outline',
    label: 'Payments due',
    sub: 'EMIs, card bills, and entries you confirm first',
  },
  overspendAlerts: {
    icon: 'alert-outline',
    label: 'Spending alerts',
    sub: 'Budget limits, big jumps',
  },
  recurringAlerts: {
    icon: 'repeat',
    label: 'Scheduled payment heads-up',
    sub: 'Day before a bill, SIP or transfer',
  },
  refundAlerts: {
    icon: 'cash-refund',
    label: 'Refund follow-ups',
    sub: 'Expected date, then 3 days later',
  },
  suuCheckins: { icon: 'sprout', label: 'Suu’s check-ins', sub: 'Two lines in Alerts' },
};

/**
 * One notification switch as a settings row. It is drawn again only when its own value (or whether the times are off,
 * which dims it) changes, not for every other switch on the page. `onToggle` is one function for every row.
 */
export const AlertRow = memo(function AlertRow({
  rowKey,
  value,
  dimmed = false,
  divider = false,
  onToggle,
}: {
  rowKey: AlertKey;
  value: boolean;
  /** No time is on, so nothing below will arrive. */
  dimmed?: boolean;
  divider?: boolean;
  onToggle: (key: AlertKey, enabled: boolean) => void;
}) {
  const row = ROWS[rowKey];
  return (
    <SettingsRow
      compact
      tone={rowKey === 'suuCheckins' ? 'mint' : 'lavender'}
      icon={row.icon}
      label={row.label}
      sub={row.sub}
      divider={divider}
      dimmed={dimmed}
      right={
        <ToggleSwitch
          accessibilityLabel={row.label}
          value={value}
          onChange={(enabled) => onToggle(rowKey, enabled)}
        />
      }
    />
  );
});
