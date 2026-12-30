import { useConfirmClose } from '@/hooks/useConfirmClose';
import { useSheetMutation } from '@/hooks/useSheetMutation';
import { SheetFlow } from '@/components/SheetFlow';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import {
  updateSavingsGoal,
  archiveSavingsGoal,
  unarchiveSavingsGoal,
  deleteSavingsGoal,
  restoreSavingsGoal,
} from '@/db/savingsGoals';
import { toMinor, inputMinor } from '@/lib/money';
import { toLocalIsoDate, addMonthsToIsoDate } from '@/lib/date';
import { DateField } from '@/components/DateField';
import { Account, SavingsGoal } from '@/types';
import { ModalSheet, SheetLink } from '@/components/ModalSheet';
import { modalFooterStyles as f } from '@/constants/theme';
import { GoalDraftHero } from './GoalDraftHero';
import { FormInput } from '@/components/FormInput';
import { PrivateAmountField } from '@/components/PrivateAmountField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { ContributeModal } from './ContributeModal';
import { GoalAccountField } from './GoalAccountField';
import { useUndoToast } from '@/components/UndoToast';
import { haptics } from '@/lib/haptics';
import { usePrivacy } from '@/theme/PrivacyContext';
import { styles } from './goals.styles';
import { showAlert } from '@/components/AppDialog';
import { useFieldError } from '@/hooks/useFieldError';
import { FormError } from '@/components/FormError';

/**
 * Edit/archive/delete a goal (from a GoalTile). Hand-added progress (`currentAmountMinor > 0`) means Archive
 * only (keeps the number); a never-funded or account-following goal can be deleted (account untouched).
 */
export function GoalDetailModal(props: GoalDetailProps) {
  return props.goal ? <GoalDetailForm key={props.goal.id} {...props} goal={props.goal} /> : null;
}

interface GoalDetailProps {
  goal: SavingsGoal | null;
  accounts: Account[];
  onClose: () => void;
  onChanged: () => void | Promise<void>;
  onRefresh?: () => void | Promise<void>;
  backLabel?: string;
}

function GoalDetailForm({
  goal,
  accounts,
  onClose,
  onChanged,
  onRefresh,
  backLabel,
}: Omit<GoalDetailProps, 'goal'> & { goal: SavingsGoal }) {
  const { show: showUndo } = useUndoToast();
  const { hideAmounts } = usePrivacy();
  const { run, pending: saving, saved, error, setError } = useSheetMutation();
  const problem = useFieldError<'name' | 'target'>(error, setError);
  const busy = saving || saved;
  const [manageReservation, setManageReservation] = useState(false);
  const [name, setName] = useState(goal.name);
  const [target, setTarget] = useState(String(goal.targetAmountMinor / 100));
  const [hasTargetDate, setHasTargetDate] = useState(!!goal.targetDate);
  const [targetDateValue, setTargetDateValue] = useState(
    () => goal.targetDate ?? addMonthsToIsoDate(toLocalIsoDate(new Date()), 12)
  );
  const [linkedAccountId, setLinkedAccountId] = useState<string | null>(goal.linkedAccountId);
  const [followProgress, setFollowProgress] = useState<number | null>(
    goal.tracksAccount ? goal.currentAmountMinor : null
  );
  const [tracksAccount, setTracksAccount] = useState(goal.tracksAccount);
  const [reservesAccount, setReservesAccount] = useState(!!goal.reservesAccount);

  const entered = JSON.stringify([
    name,
    target,
    hasTargetDate && targetDateValue,
    linkedAccountId,
    tracksAccount,
    reservesAccount,
  ]);
  const [openedWith] = useState(entered);
  const askThenClose = useConfirmClose(() => !saved && entered !== openedWith, onClose);

  // Same rule as AddGoalModal: picking a savings account starts on Follow, any other starts by hand.
  const pickAccount = (id: string | null) => {
    setFollowProgress(id === goal.linkedAccountId && goal.tracksAccount ? goal.currentAmountMinor : null);
    setLinkedAccountId(id);
    setReservesAccount(false);
    setTracksAccount(accounts.find((a) => a.id === id)?.type === 'savings');
  };

  const submit = () =>
    run(async () => {
      setError(null);
      if (!name.trim()) {
        throw problem.fail('name', 'Enter a name');
      }
      const targetAmountMinor = toMinor(Number(target || '0'));
      if (!Number.isFinite(targetAmountMinor) || targetAmountMinor <= 0) {
        throw problem.fail('target', 'Enter a valid target amount');
      }
      const targetDate = hasTargetDate ? targetDateValue : null;
      await updateSavingsGoal(goal.id, {
        name: name.trim(),
        targetAmountMinor,
        targetDate,
        linkedAccountId,
        tracksAccount,
        reservesAccount,
      });
    }, onChanged);

  const confirmArchive = (release = false) => {
    showAlert(
      `Archive “${goal.name}”?`,
      goal.reservesAccount
        ? release
          ? 'Its reserved money is released. The account balance stays the same.'
          : 'Its money stays reserved, so other goals can’t use it until you release it.'
        : goal.tracksAccount
          ? 'Tracking stops and its progress shows zero. The account balance stays the same. Unarchive it to track again.'
          : 'Hides it from the active list. Its saved amount stays. You can unarchive it later.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: () => run(() => archiveSavingsGoal(goal.id, release), onChanged),
        },
      ]
    );
  };

  const onUnarchive = () => run(() => unarchiveSavingsGoal(goal.id), onChanged);

  const deleteNow = () =>
    run(
      () => deleteSavingsGoal(goal.id),
      async (snapshot) => {
        haptics.warn();
        showUndo(`Deleted “${goal.name}”`, async () => {
          await restoreSavingsGoal(snapshot);
          await onChanged();
        });
        await onChanged();
      }
    );
  const confirmDelete = () =>
    showAlert(`Delete “${goal.name}”?`, 'You can undo this right after.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteNow() },
    ]);

  const draftSavedMinor = reservesAccount
    ? goal.reservesAccount && goal.linkedAccountId === linkedAccountId
      ? goal.currentAmountMinor
      : 0
    : tracksAccount
      ? followProgress
      : (goal.manualAmountMinor ??
        (!goal.tracksAccount && !goal.reservesAccount ? goal.currentAmountMinor : 0));

  // A live card of the goal as typed, then the form. Archive and delete are quiet links at the end.
  return (
    <SheetFlow>
      <ModalSheet
        flowPage
        dismissible={!saving}
        title="Edit goal"
        backLabel={backLabel}
        visible={!manageReservation}
        onClose={askThenClose}
        footer={
          <View style={f.footerCol}>
            <FormError message={problem.rest} />
            <PrimaryButton
              loading={saving}
              title={saving ? 'Saving…' : saved ? 'Goal saved' : 'Save changes'}
              onPress={submit}
              disabled={busy}
            />
          </View>
        }
      >
        <View
          pointerEvents={busy ? 'none' : 'auto'}
          accessibilityElementsHidden={busy}
          importantForAccessibility={busy ? 'no-hide-descendants' : 'auto'}
        >
          {draftSavedMinor !== null && (
            <GoalDraftHero
              name={name.trim() || goal.name}
              savedMinor={draftSavedMinor}
              targetMinor={inputMinor(target) || goal.targetAmountMinor}
              targetDate={hasTargetDate ? targetDateValue : null}
            />
          )}
          <FormInput
            label="Goal name"
            error={problem.at('name')}
            editable={!busy}
            value={name}
            onChangeText={setName}
            maxLength={80}
            placeholder="e.g. Goa trip"
          />
          <PrivateAmountField
            sensitive
            label="Target amount"
            error={problem.at('target')}
            editable={!busy}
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
              minDate={toLocalIsoDate(new Date())}
            />
          )}

          <GoalAccountField
            accounts={accounts}
            accountId={linkedAccountId}
            tracks={tracksAccount}
            onProgress={setFollowProgress}
            reserves={reservesAccount}
            onChangeReserves={setReservesAccount}
            onChangeAccount={pickAccount}
            onChangeTracks={setTracksAccount}
            goalId={goal.id}
            manualAmountMinor={
              goal.manualAmountMinor ??
              (goal.tracksAccount || goal.reservesAccount ? 0 : goal.currentAmountMinor)
            }
          />

          {goal.reservesAccount && (
            <>
              <Text style={styles.modalHint}>
                Release the reservation to change the account or how it’s tracked.
              </Text>
              <PrimaryButton
                variant="secondary"
                title="Manage reservation"
                onPress={() => setManageReservation(true)}
                disabled={busy}
              />
            </>
          )}
          {!hideAmounts && goal.letterRevealed && goal.noteToSelf && (
            <>
              <Text style={styles.fieldLabel}>Why you started this</Text>
              <Text style={styles.letterNote}>&ldquo;{goal.noteToSelf}&rdquo;</Text>
            </>
          )}

          {goal.archived ? (
            <SheetLink
              label={busy ? 'Working…' : 'Unarchive goal'}
              onPress={onUnarchive}
              disabled={busy}
              danger={false}
            />
          ) : goal.hasHistory ||
            (!goal.tracksAccount && (goal.currentAmountMinor > 0 || goal.reservesAccount)) ? (
            <View>
              <SheetLink
                label={
                  busy ? 'Working…' : goal.reservesAccount ? 'Archive and keep reserved' : 'Archive goal'
                }
                onPress={() => confirmArchive()}
                disabled={busy}
              />
              {goal.reservesAccount && (
                <SheetLink
                  label="Release reservation and archive"
                  onPress={() => confirmArchive(true)}
                  disabled={busy}
                />
              )}
            </View>
          ) : (
            <SheetLink label={busy ? 'Working…' : 'Delete goal'} onPress={confirmDelete} disabled={busy} />
          )}
        </View>
      </ModalSheet>
      <ContributeModal
        backLabel="Back to goal"
        goal={manageReservation ? goal : null}
        onClose={() => setManageReservation(false)}
        onContributed={async () => {
          setManageReservation(false);
          try {
            await (onRefresh ?? onChanged)();
          } catch {
            setError(
              'Your reservation was saved, but the goal couldn’t refresh. Reopen it to see the updated progress.'
            );
          }
        }}
      />
    </SheetFlow>
  );
}
