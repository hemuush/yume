import { View } from 'react-native';
import { LayoutAnimationConfig } from 'react-native-reanimated';
import { styles } from '@/features/add/add.styles';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { StagedList } from '@/features/add/components/StagedList';
import { AddEntryAmount, AMOUNT_KEYS } from '@/features/add/components/AddEntryAmount';
import { AddEntryDraftNotices, DRAFT_NOTICES_KEYS } from '@/features/add/components/AddEntryDraftNotices';
import { AddEntryFields, FIELDS_KEYS } from '@/features/add/components/AddEntryFields';
import { AddEntryLoadNotice, LOAD_NOTICE_KEYS } from '@/features/add/components/AddEntryLoadNotice';
import { memoByModelKeys } from '@/features/add/utils/memoByModelKeys';
import type { AddEntryModel } from '@/features/add/types/addEntryModel';
import type { ReactElement } from 'react';

// Each section is drawn again only when a field of the model it reads changes.
const LoadNotice = memoByModelKeys(AddEntryLoadNotice, LOAD_NOTICE_KEYS);
const Amount = memoByModelKeys(AddEntryAmount, AMOUNT_KEYS);
const DraftNotices = memoByModelKeys(AddEntryDraftNotices, DRAFT_NOTICES_KEYS);
const Fields = memoByModelKeys(AddEntryFields, FIELDS_KEYS);

type Props = { model: AddEntryModel };
export function AddEntryBody({ model }: Props): ReactElement {
  const { formBusy, formReady, footerHeight, rows, accounts, categories, removeRow } = model;

  return (
    <View style={styles.entryBody}>
      <View
        style={styles.pinnedAmount}
        pointerEvents={formBusy ? 'none' : 'auto'}
        accessibilityElementsHidden={formBusy}
        importantForAccessibility={formBusy ? 'no-hide-descendants' : 'auto'}
      >
        <Amount model={model} />
      </View>
      <KeyboardAwareScrollView
        pointerEvents={formBusy ? 'none' : 'auto'}
        accessibilityElementsHidden={formBusy}
        importantForAccessibility={formBusy ? 'no-hide-descendants' : 'auto'}
        contentContainerStyle={styles.bodyScroll}
        keyboardShouldPersistTaps="handled"
        // Clears the sticky footer that rides on the keyboard, not just the keyboard: a focused field (the
        // category search) would otherwise sit right behind Save.
        bottomOffset={footerHeight + 12}
      >
        <LoadNotice model={model} />
        <DraftNotices model={model} />
        {/* What is already on the list comes first, then the fields of the next one. */}
        {rows.length > 0 && (
          <StagedList rows={rows} accounts={accounts} categories={categories} onRemove={removeRow} />
        )}
        {formReady && (
          <LayoutAnimationConfig skipEntering>
            <Fields model={model} />
          </LayoutAnimationConfig>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}
