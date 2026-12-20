import { memo, useCallback } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';
import { DOCK_ENTER } from '@/lib/animation';
import { Text } from '@/components/Text';
import { useKeyboardOpen } from '@/components/useKeyboardOpen';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { PrimaryButton } from '@/components/PrimaryButton';
import { styles } from '@/features/add/add.styles';
import { AmountPad } from '@/components/AmountPad';
import { AddDetailRow } from '@/features/add/AddDetailRow';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { useFontScale } from '@/hooks/useFontScale';
import type { AddEntryModel } from '@/features/add/types/addEntryModel';
import type { ReactElement } from 'react';

// The account, date and note row is drawn again only when what it shows changes, not for each digit typed above it.
const DetailRow = memo(AddDetailRow);

/** What this section of the Add page reads from the model; it is drawn again only when one of them changes. */
export const FOOTER_KEYS = [
  'saveTitle',
  'saveDone',
  'saving',
  'submit',
  'splitParts',
  'formReady',
  'addingRow',
  'isLinked',
  'cannotSave',
  'currentProblem',
  'dockHint',
  'editingId',
  'addRow',
  'setFooterHeight',
  'insets',
  'error',
  'repeatWarning',
  'invalidAmount',
  'rows',
  'formBusy',
  'type',
  'effectiveAccount',
  'date',
  'today',
  'yesterday',
  'note',
  'noteEditing',
  'refund',
  'setNote',
  'setNoteEditing',
  'setAccountSheetOpen',
  'setCalendarOpen',
  'setRefund',
  'setError',
  'openSplit',
  'padVisible',
  'onPadKey',
  'clearAmount',
] as const satisfies readonly (keyof AddEntryModel)[];

type Props = { model: Pick<AddEntryModel, (typeof FOOTER_KEYS)[number]> };
export function AddEntryFooter({ model }: Props): ReactElement {
  const keyboardOpen = useKeyboardOpen();
  const { accent } = useAccent();
  const stackActions = useFontScale() > theme.accessibility.reflowFontScale;
  const {
    saveTitle,
    saveDone,
    saving,
    submit,
    splitParts,
    formReady,
    addingRow,
    isLinked,
    cannotSave,
    currentProblem,
    dockHint,
    editingId,
    addRow,
    setFooterHeight,
    insets,
    error,
    repeatWarning,
    invalidAmount,
    rows,
    formBusy,
    type,
    effectiveAccount,
    date,
    today,
    yesterday,
    note,
    noteEditing,
    refund,
    setNote,
    setNoteEditing,
    setAccountSheetOpen,
    setCalendarOpen,
    setRefund,
    setError,
    openSplit,
    padVisible,
    onPadKey,
    clearAmount,
  } = model;

  const onPickAccount = useCallback(() => setAccountSheetOpen(true), [setAccountSheetOpen]);
  const onPickDate = useCallback(() => setCalendarOpen(true), [setCalendarOpen]);
  const onToggleRefund = useCallback(() => {
    setRefund((r) => !r);
    setError(null);
  }, [setRefund, setError]);

  const saveButton = (
    <PrimaryButton
      title={saveTitle}
      icon="check"
      done={saveDone}
      loading={saving && !saveDone}
      onPress={submit}
      disabled={!formReady || saving || addingRow || saveDone || isLinked || cannotSave}
      style={[styles.saveBtn, stackActions && styles.saveBtnStacked]}
    />
  );

  // The category prompt sits beside the picker once the form is ready.
  const categoryPromptShown = formReady && !splitParts && dockHint === 'Pick a category';
  const statusHint =
    (!editingId || formReady) &&
    !error &&
    !repeatWarning &&
    !splitParts &&
    !invalidAmount &&
    !categoryPromptShown
      ? dockHint
      : undefined;

  const addToListDisabled = !formReady || saving || addingRow || saveDone || !!currentProblem;

  const addToListButton = !editingId && !splitParts && (
    <Pressable
      onPress={addRow}
      disabled={addToListDisabled}
      style={withPressedTint(accent, [styles.addToList, addToListDisabled && styles.actionDisabled])}
      accessibilityRole="button"
      accessibilityState={{ disabled: addToListDisabled }}
      accessibilityHint="Keeps this entry on a list and starts the next one; Save saves them all"
    >
      <Feather name="plus" size={14} color={theme.colors.textPrimary} />
      {!addingRow && <Feather name="plus" size={16} color={theme.colors.textPrimary} accessible={false} />}
      <Text style={styles.addToListText}>{addingRow ? 'Adding…' : 'Add more'}</Text>
    </Pressable>
  );
  const actions = (
    <View style={[styles.actionRow, stackActions && styles.actionRowStacked]}>
      {addToListButton}
      {saveButton}
    </View>
  );
  return (
    <KeyboardStickyView
      enabled={keyboardOpen}
      onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
      offset={{ opened: insets.bottom }}
      style={[styles.footer, { paddingBottom: insets.bottom + 8 }]}
    >
      {(!!statusHint || rows.length > 0 || !!error) && (
        <View style={styles.footerStatus}>
          {statusHint ? (
            <Text style={styles.formHint} accessibilityLiveRegion="polite">
              {statusHint}
            </Text>
          ) : null}
          {rows.length > 0 && <Text style={styles.queueHint}>{rows.length} on your list</Text>}
          {!!error && (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          )}
        </View>
      )}
      <View
        pointerEvents={formBusy || !formReady ? 'none' : 'auto'}
        accessibilityElementsHidden={formBusy || !formReady}
        importantForAccessibility={formBusy || !formReady ? 'no-hide-descendants' : 'auto'}
      >
        <DetailRow
          type={type}
          accountName={formReady ? effectiveAccount?.name : 'Account'}
          date={date}
          today={today}
          yesterday={yesterday}
          note={note}
          noteEditing={noteEditing}
          isLinked={isLinked}
          refund={refund}
          splitCount={splitParts ? splitParts.length : null}
          hasList={rows.length > 0}
          onNoteChange={setNote}
          onNoteEditing={setNoteEditing}
          onPickAccount={onPickAccount}
          onPickDate={onPickDate}
          onToggleRefund={onToggleRefund}
          onSplit={openSplit}
        />
      </View>
      <LayoutAnimationConfig skipEntering>
        {padVisible && !keyboardOpen && (
          <Animated.View entering={DOCK_ENTER} style={styles.keypadSpacing}>
            <AmountPad onKey={onPadKey} onClear={clearAmount} />
          </Animated.View>
        )}
      </LayoutAnimationConfig>
      {actions}
    </KeyboardStickyView>
  );
}
