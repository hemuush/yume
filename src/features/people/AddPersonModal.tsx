import { useState } from 'react';
import { View } from 'react-native';
import { createPerson } from '@/db/people';
import { FormInput } from '@/components/FormInput';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ModalSheet } from '@/components/ModalSheet';
import { FormError } from '@/components/FormError';
import { modalFooterStyles as f } from '@/constants/theme';
import { styles } from './people.styles';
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

  const submit = async () => {
    setError(null);
    if (!name.trim()) {
      setError('Enter a name');
      return;
    }
    setSaving(true);
    try {
      const person = await createPerson({ name: name.trim() });
      setName('');
      onCreated(person);
    } catch (e) {
      setError(errorMessage(e));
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
          <FormError message={error} style={styles.errorText} />
          <PrimaryButton
            loading={saving}
            title={saving ? 'Saving…' : 'Add person'}
            onPress={submitOnce}
            disabled={saving}
          />
        </View>
      }
    >
      <FormInput
        label="Name"
        value={name}
        onChangeText={setName}
        maxLength={80}
        placeholder="e.g. Roommate"
        autoCapitalize="words"
      />
    </ModalSheet>
  );
}
