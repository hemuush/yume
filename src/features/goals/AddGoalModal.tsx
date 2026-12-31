import { useConfirmClose } from '@/hooks/useConfirmClose';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { createSavingsGoal } from '@/db/savingsGoals';
import { toMinor, inputMinor, formatMoney } from '@/lib/money';
import { dayMonthYear } from '@/lib/dateLabels';
import { goalPlan } from './goalPlan';
import { toLocalIsoDate, addMonthsToIsoDate } from '@/lib/date';
import { DateField } from '@/components/DateField';
import { Account } from '@/types';
import { ModalSheet } from '@/components/ModalSheet';
import { DraftCard } from '@/components/DraftCard';
import { modalFooterStyles as f, theme } from '@/constants/theme';
import { FormInput } from '@/components/FormInput';
import { NOTE_MAX_LENGTH } from '@/lib/textLimits';
import { AmountField } from '@/components/AmountField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { useFieldError } from '@/hooks/useFieldError';
import { FieldError } from '@/components/FieldError';
import { FormError } from '@/components/FormError';
import { GoalAccountField } from './GoalAccountField';
import { styles } from './goals.styles';
import { useSheetMutation } from '@/hooks/useSheetMutation';
import { noBreak } from '@/lib/keepTogether';

export function AddGoalModal(props: AddGoalProps) {
  return props.visible ? <AddGoalForm {...props} /> : null;
}

interface AddGoalProps {
  visible: boolean;
  accounts: Account[];
  onClose: () => void;
  onCreated: () => void | Promise<void>;
}

function AddGoalForm({ visible, accounts, onClose, onCreated }: AddGoalProps) {
  const today = toLocalIsoDate(new Date());
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [hasTargetDate, setHasTargetDate] = useState(false);
  const [targetDateValue, setTargetDateValue] = useState(() => addMonthsToIsoDate(today, 12));
  const [linkedAccountId, setLinkedAccountId] = useState<string | null>(null);
  const [tracksAccount, setTracksAccount] = useState(false);
  const [reservesAccount, setReservesAccount] = useState(false);
  const [noteToSelf, setNoteToSelf] = useState('');
  const { run, pending: saving, saved, error, setError } = useSheetMutation();

  // A savings account is almost always where a goal's money really sits,
  // so picking one starts on Follow; any other account starts by hand.
  const pickAccount = (id: string | null) => {
    setLinkedAccountId(id);
    setReservesAccount(false);
    setTracksAccount(accounts.find((a) => a.id === id)?.type === 'savings');
  };

  const askThenClose = useConfirmClose(
    () => !saved && [name, target, noteToSelf].some((text) => text.trim()),
    onClose
  );

  const targetMinor = inputMinor(target);
  // The same monthly figure the goal screens show, worked out as if nothing were saved yet.
  const pace =
    hasTargetDate && targetMinor > 0
      ? goalPlan(
          {
            currentAmountMinor: 0,
            targetAmountMinor: targetMinor,
            targetDate: targetDateValue,
            createdAt: today,
          },
          today
        ).perMonthMinor
      : null;

  const problem = useFieldError<'name' | 'target' | 'account'>(error, setError);
  const submit = async () => {
    setError(null);
    if (!name.trim()) {
      problem.fail('name', 'Enter a name');
      return;
    }
    const targetAmountMinor = toMinor(Number(target || '0'));
    if (!Number.isFinite(targetAmountMinor) || targetAmountMinor <= 0) {
      problem.fail('target', 'Enter a valid target amount');
      return;
    }
    const targetDate = hasTargetDate ? targetDateValue : null;
    if (linkedAccountId && !accounts.some((a) => a.id === linkedAccountId && !a.archived)) {
      problem.fail('account', 'Choose an available account or None');
      return;
    }
    await run(
      () =>
        createSavingsGoal({
          name: name.trim(),
          targetAmountMinor,
          targetDate,
          linkedAccountId,
          tracksAccount,
          reservesAccount,
          noteToSelf,
        }),
      onCreated
    );
  };

  return (
    <ModalSheet
      dismissible={!saving}
      title="New goal"
      visible={visible}
      onClose={askThenClose}
      footer={
        <View style={f.footerCol}>
          <FormError message={problem.rest} />
          <PrimaryButton
            loading={saving}
            title={saving ? 'Saving…' : saved ? 'Goal saved' : 'Create goal'}
            onPress={submit}
            disabled={saving || saved}
          />
        </View>
      }
    >
      <View
        pointerEvents={saving || saved ? 'none' : 'auto'}
        accessibilityElementsHidden={saving || saved}
        importantForAccessibility={saving || saved ? 'no-hide-descendants' : 'auto'}
      >
        <DraftCard
          hue={theme.colors.secondary}
          icon="piggy-bank-outline"
          title={name.trim() || 'New goal'}
          kicker={
            hasTargetDate
              ? `Savings goal · ${noBreak(`by ${dayMonthYear(targetDateValue)}`)}`
              : 'Savings goal'
          }
          figure={targetMinor > 0 ? formatMoney(targetMinor) : undefined}
          per="target"
          meta={
            pace != null
              ? `${formatMoney(pace)} a month to get there ${noBreak(`by ${dayMonthYear(targetDateValue)}`)}`
              : undefined
          }
        />
        <FormInput
          label="Goal name"
          error={problem.at('name')}
          editable={!saving && !saved}
          value={name}
          onChangeText={setName}
          maxLength={80}
          placeholder="e.g. Goa trip"
        />
        <AmountField
          label="Target amount"
          error={problem.at('target')}
          editable={!saving && !saved}
          value={target}
          onChangeText={setTarget}
          placeholder="e.g. 40000"
        />

        <View style={styles.toggleRow}>
          <Text style={styles.toggleLabel}>By a specific date</Text>
          <ToggleSwitch
            accessibilityLabel="By a specific date"
            value={hasTargetDate}
            onChange={setHasTargetDate}
          />
        </View>
        {hasTargetDate && (
          <DateField
            label="Target date"
            value={targetDateValue}
            onChange={setTargetDateValue}
            minDate={today}
          />
        )}

        <GoalAccountField
          accounts={accounts}
          accountId={linkedAccountId}
          tracks={tracksAccount}
          reserves={reservesAccount}
          onChangeReserves={setReservesAccount}
          onChangeAccount={pickAccount}
          onChangeTracks={setTracksAccount}
        />
        <FieldError message={problem.at('account')} />

        <FormInput
          label="Why this goal? (optional)"
          editable={!saving && !saved}
          value={noteToSelf}
          onChangeText={setNoteToSelf}
          maxLength={NOTE_MAX_LENGTH}
          placeholder="For the trip I keep putting off…"
          multiline
          numberOfLines={3}
          style={styles.noteInput}
        />
        <Text style={styles.modalHint}>Shown again when you reach the goal.</Text>
      </View>
    </ModalSheet>
  );
}
