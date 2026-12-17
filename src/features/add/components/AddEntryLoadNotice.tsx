import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { styles } from '@/features/add/add.styles';
import type { AddEntryModel } from '@/features/add/types/addEntryModel';
import type { ReactElement } from 'react';

/** What this section of the Add page reads from the model; it is drawn again only when one of them changes. */
export const LOAD_NOTICE_KEYS = [
  'formReady',
  'error',
  'retryLoad',
  'isLinked',
] as const satisfies readonly (keyof AddEntryModel)[];

type Props = { model: Pick<AddEntryModel, (typeof LOAD_NOTICE_KEYS)[number]> };
export function AddEntryLoadNotice({ model }: Props): ReactElement {
  const { formReady, error, retryLoad, isLinked } = model;

  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (formReady || error) return;
    const timer = setTimeout(() => setSlow(true), 180);
    return () => clearTimeout(timer);
  }, [formReady, error]);
  return (
    <>
      {!formReady && (!!error || slow) && (
        <View style={styles.section}>
          <Text style={styles.formHint}>{error ? 'The entry could not be loaded.' : 'Loading entry…'}</Text>
          {error && <PrimaryButton compact variant="secondary" title="Retry loading" onPress={retryLoad} />}
        </View>
      )}
      {isLinked && (
        <View style={[styles.noteCard, styles.linkedNote]}>
          <Text style={styles.linkedText}>
            This entry is tied to a loan or a person&rsquo;s ledger — edit it from there.
          </Text>
        </View>
      )}
    </>
  );
}
