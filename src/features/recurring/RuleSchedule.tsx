import { View } from 'react-native';
import { AmountField } from '@/components/AmountField';
import { FieldError } from '@/components/FieldError';
import { DateField } from '@/components/DateField';
import { DateTile } from '@/components/DateTile';
import { screenStyles as h } from '@/components/screenStyles';
import { SettingsRow } from '@/components/SettingsRow';
import { SheetTabs } from '@/components/SheetTabs';
import { Text } from '@/components/Text';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { shade } from '@/lib/color';
import { useAccent } from '@/theme/AccentContext';
import type { RecurrenceFrequency, RecurringRule } from '@/types';
import { styles } from './recurring.styles';
import { frequencyNoun, previewRuns, typedInterval } from './recurring.helpers';

const FREQUENCIES: { label: string; value: RecurrenceFrequency }[] = [
  { label: 'Daily', value: 'daily' },
  { label: 'Weekly', value: 'weekly' },
  { label: 'Monthly', value: 'monthly' },
  { label: 'Yearly', value: 'yearly' },
];

const POSTING_MODES: { label: string; value: 'automatic' | 'confirm' }[] = [
  { label: 'Automatic', value: 'automatic' },
  { label: 'Confirm first', value: 'confirm' },
];

/** The sheet's Schedule page: how it is recorded, how often, from when and until when, and the next dates that gives. */
export function RuleSchedule({
  editing,
  postingMode,
  onPostingMode,
  frequency,
  onFrequency,
  interval,
  onInterval,
  startDate,
  onStartDate,
  endDate,
  suggestedEndDate,
  onEnds,
  onEndDate,
  anchorDay,
  onNextOccurrence,
  intervalError,
  endError,
}: {
  editing: RecurringRule | null;
  postingMode: 'automatic' | 'confirm';
  onPostingMode: (mode: 'automatic' | 'confirm') => void;
  frequency: RecurrenceFrequency;
  onFrequency: (frequency: RecurrenceFrequency) => void;
  /** "Every N", as typed. */
  interval: string;
  onInterval: (interval: string) => void;
  startDate: string;
  onStartDate: (iso: string) => void;
  /** Null while it has no end. */
  endDate: string | null;
  /** The date the end starts at once it is switched on. */
  suggestedEndDate: string;
  onEnds: (ends: boolean) => void;
  onEndDate: (iso: string) => void;
  /** A new entry's real day of the month, when its first date is a clamped one. */
  anchorDay: number | undefined;
  onNextOccurrence: () => void;
  intervalError?: string | null;
  endError?: string | null;
}) {
  const { accent } = useAccent();
  const upcoming = previewRuns({
    editing,
    startDate,
    frequency,
    interval: typedInterval(interval, frequency),
    anchorDay,
    endDate,
  });
  return (
    <>
      {editing?.active && (
        <View style={[h.card, h.cardInSheet]}>
          <SettingsRow
            compact
            icon="calendar"
            label="Next one only"
            value="Change or skip"
            onPress={onNextOccurrence}
          />
        </View>
      )}
      <Text style={styles.fieldLabel}>Recording</Text>
      <SheetTabs options={POSTING_MODES} value={postingMode} onChange={onPostingMode} />
      <Text style={[styles.hint, styles.hintUnderTabs]}>
        {postingMode === 'confirm'
          ? 'Nothing is recorded until you confirm it.'
          : 'Recorded for you once it’s due.'}
      </Text>
      <Text style={styles.fieldLabel}>Repeats</Text>
      <SheetTabs options={FREQUENCIES} value={frequency} onChange={onFrequency} />
      <AmountField
        decimal={false}
        label={`Every how many ${frequencyNoun(frequency, 2)}`}
        error={intervalError}
        value={interval}
        onChangeText={onInterval}
        placeholder="1"
      />
      <DateField label={editing ? 'Next entry on' : 'Starts on'} value={startDate} onChange={onStartDate} />
      <View style={styles.endDateRow}>
        <Text style={styles.endDateLabel}>Ends on a date</Text>
        <ToggleSwitch value={endDate !== null} onChange={onEnds} accessibilityLabel="Ends on a date" />
      </View>
      {endDate !== null && (
        <DateField label="Ends on" value={suggestedEndDate} onChange={onEndDate} minDate={startDate} />
      )}
      <FieldError message={endError} />
      {/* None while the end is before the start: Save says so. */}
      {upcoming.length > 0 && (
        <>
          <Text style={styles.fieldLabel}>Coming up</Text>
          <View style={styles.upcoming}>
            {upcoming.map((d, i) => (
              <DateTile key={d} iso={d} background={i === 0 ? shade(accent, 95) : undefined} />
            ))}
          </View>
        </>
      )}
    </>
  );
}
