import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AmountField } from '@/components/AmountField';
import { Chip } from '@/components/Chip';
import { ModalSheet, SheetLink } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { useFieldError } from '@/hooks/useFieldError';
import { FormError } from '@/components/FormError';
import { theme, modalFooterStyles as f } from '@/constants/theme';
import { setDailySpendingGoal } from '@/db/settings';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { errorMessage } from '@/lib/errorMessage';
import { formatMoney, toMajor, toMinor } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';

/** Amounts offered with one tap, in whole currency units: rupee-sized by default, smaller for the strong currencies. */
const QUICK_PICKS = [1000, 1500, 2000, 3000];
const SMALL_PICKS = [20, 30, 50, 80];
const STRONG = new Set(['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'AUD', 'SGD']);

/**
 * The daily spending goal, set from Home (it used to live in Settings). One field, a few quick amounts, and a line on
 * what the month's pace allows, since the goal and that estimate are different numbers. A goal can be cleared.
 */
export function DailyGoalSheet({
  visible,
  goalMinor,
  currency,
  paceMinor,
  onClose,
  onSaved,
}: {
  visible: boolean;
  /** The saved goal in minor units, or null when there is none. */
  goalMinor: number | null;
  currency: string;
  /** What the month's remaining money allows a day, when known. */
  paceMinor: number | null;
  onClose: () => void;
  /** The goal was saved or cleared: Home reloads. */
  onSaved: () => void;
}) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const problem = useFieldError<'amount'>(error, setError);
  const [saving, setSaving] = useState(false);
  // The draft restarts from the saved goal each time the sheet opens, so a typo never lingers after closing unsaved.
  useEffect(() => {
    if (visible) {
      setInput(goalMinor != null ? String(toMajor(goalMinor)) : '');
      setError(null);
    }
  }, [visible, goalMinor]);

  const run = useSaveOnce(async (value: number | null) => {
    setSaving(true);
    setError(null);
    try {
      await setDailySpendingGoal(value);
      onSaved();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  });
  const save = () => {
    const minor = toMinor(Number(input || '0'));
    if (!Number.isFinite(minor) || minor <= 0) {
      problem.fail('amount', 'Enter a valid daily amount');
      return;
    }
    return run(minor);
  };
  const typed = toMinor(Number(input || '0'));
  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      dismissible={!saving}
      title="Daily goal"
      footer={
        <View style={f.footerCol}>
          <FormError message={problem.rest} />
          <PrimaryButton
            title={saving ? 'Saving…' : 'Save goal'}
            loading={saving}
            onPress={() => void save()}
          />
        </View>
      }
    >
      <AmountField
        label="A day"
        error={problem.at('amount')}
        value={input}
        onChangeText={setInput}
        placeholder="e.g. 2000"
      />
      <View style={styles.picks}>
        {(STRONG.has(currency) ? SMALL_PICKS : QUICK_PICKS).map((amount) => (
          <Chip
            key={amount}
            label={formatMoney(toMinor(amount), currency)}
            active={typed === toMinor(amount)}
            onPress={() => setInput(String(amount))}
          />
        ))}
      </View>
      {paceMinor != null && paceMinor > 0 && (
        <Text style={styles.hint}>
          This month’s money allows about {formatMoney(paceMinor, currency)} a day from here.
        </Text>
      )}
      {goalMinor != null && <SheetLink label="Remove the goal" onPress={() => void run(null)} />}
    </ModalSheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    picks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
    hint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 18,
      color: theme.colors.textSecondary,
      marginTop: 10,
    },
  })
);
