import { FormError } from '@/components/FormError';
import { View } from 'react-native';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { modalFooterStyles as f } from '@/constants/theme';
import type { SavingsGoal } from '@/types';
import { GoalLetterReveal } from './GoalLetterReveal';
import type { GoalLetter } from './useGoalLetter';

/** The note written when the goal was made, shown once it is reached. */
export function GoalLetterSheet({ letter, goal }: { letter: GoalLetter; goal: SavingsGoal }) {
  return (
    <ModalSheet
      visible
      title="Goal completed"
      dismissible={!letter.saving}
      onClose={() => void letter.acknowledge(true)}
      footer={
        <View style={f.footerCol}>
          <FormError message={letter.error} />
          <PrimaryButton loading={letter.saving} title="Done" onPress={() => void letter.acknowledge()} />
        </View>
      }
    >
      <GoalLetterReveal
        goalName={goal.name}
        note={goal.noteToSelf ?? ''}
        targetAmountMinor={goal.targetAmountMinor}
      />
    </ModalSheet>
  );
}
