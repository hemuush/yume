import { useState } from 'react';
import { View } from 'react-native';
import { createPerson } from '@/db/people';
import { FormInput } from '@/components/FormInput';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ModalSheet } from '@/components/ModalSheet';
import { useFieldError } from '@/hooks/useFieldError';
import { FormError } from '@/components/FormError';
import { modalFooterStyles as f } from '@/constants/theme';
import { errorMessage } from '@/lib/errorMessage';
import type { Person } from '@/types';
import { useConfirmClose } from '@/hooks/useConfirmClose';
import { useSaveOnce } from '@/hooks/useSaveOnce';

export function AddPersonModal({
  visible,
  onClose,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  /** The person just added. */
  onCreated: (person: Person) => void;
}) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = useFieldError<'name'>(error, setError);

  const submit = async () => {
    setError(null);
    if (!name.trim()) {
      problem.fail('name', 'Enter a name');
      return;
    }
    setSaving(true);
    try {
      const person = await createPerson({ name: name.trim() });
      setName('');
      onCreated(person);
    } catch (e) {
      const message = errorMessage(e);
      if (message.includes('already in Friends')) problem.fail('name', message);
      else setError(message);
    } finally {
      setSaving(false);
    }
  };
  const submitOnce = useSaveOnce(submit);
  // The sheet stays mounted, so an old name or error would greet the next person.
  const askThenClose = useConfirmClose(
    () => !!name.trim(),
    () => {
      setName('');
      setError(null);
      onClose();
    }
  );

  return (
    <ModalSheet
      dismissible={!saving}
      visible={visible}
      onClose={askThenClose}
      variant="center"
      title="New person"
      footer={
        <View style={f.footerCol}>
          <FormError message={problem.rest} />
          <PrimaryButton
            loading={saving}
            title={saving ? 'Saving…' : 'Create person'}
            onPress={submitOnce}
            disabled={saving}
          />
        </View>
      }
    >
      <FormInput
        label="Name"
        error={problem.at('name')}
        value={name}
        onChangeText={setName}
        maxLength={80}
        placeholder="e.g. Roommate"
        autoCapitalize="words"
      />
    </ModalSheet>
  );
}
