import { useEffect, useState } from 'react';
import { View, Keyboard, Pressable, StyleSheet } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { withPressed } from '@/lib/pressed';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Chip } from '@/components/Chip';
import { listExpenseLabels } from '@/db/expenseLabels';
import { usePrivacy } from '@/theme/PrivacyContext';
import { theme } from '@/constants/theme';
import { FIELD_LABEL } from '@/constants/textStyles';
import { NOTE_MAX_LENGTH } from '@/lib/textLimits';
import { themedStyles } from '@/theme/themedStyles';

/** How many recent labels show before "Show more", and after it. */
const FIRST_LABELS = 8;
const MOST_LABELS = 50;

/** The label of an expense: type a new one, or tap one used before. */
export function ExpenseLabelSheet({
  visible,
  value,
  onClose,
  onPick,
}: {
  visible: boolean;
  value: string;
  onClose: () => void;
  onPick: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [snapshot, setSnapshot] = useState<{ hideAmounts: boolean; labels: string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const { hideAmounts } = usePrivacy();
  useEffect(() => {
    if (visible) {
      setDraft(value);
      setExpanded(false);
    }
  }, [visible, value]);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    setSnapshot(null);
    setFailed(false);
    void listExpenseLabels('', hideAmounts).then(
      (labels) => {
        if (active) setSnapshot({ hideAmounts, labels });
      },
      () => {
        if (active) setFailed(true);
      }
    );
    return () => {
      active = false;
    };
  }, [visible, hideAmounts, attempt]);
  const typed = draft.trim();
  // Never the labels read under the other privacy setting: they can name what is hidden.
  const loaded = snapshot?.hideAmounts === hideAmounts ? snapshot.labels : null;
  const matching = (loaded ?? []).filter((label) => label.toLowerCase().includes(typed.toLowerCase()));
  const close = () => {
    Keyboard.dismiss();
    onClose();
  };
  const pick = (label: string) => {
    onPick(label);
    close();
  };
  return (
    <ModalSheet
      visible={visible}
      onClose={close}
      title="Expense label"
      size="compact"
      footer={
        <PrimaryButton
          title={typed ? 'Use label' : value.trim() ? 'Remove label' : 'Done'}
          onPress={() => pick(typed)}
        />
      }
    >
      <TextInput
        value={draft}
        onChangeText={setDraft}
        placeholder="Find or create a label"
        placeholderTextColor={theme.colors.textMuted}
        accessibilityLabel="Expense label"
        maxLength={NOTE_MAX_LENGTH}
        // A new label is a name (a shop, a person): the keyboard may capitalise it, but must not "correct" it.
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={() => pick(typed)}
        style={s.input}
      />
      {failed && (
        <>
          <Text style={s.error}>Couldn’t load your recent labels. You can still type one.</Text>
          <Pressable
            onPress={() => setAttempt((n) => n + 1)}
            accessibilityRole="button"
            style={withPressed(s.action)}
          >
            <Text style={s.link}>Retry</Text>
          </Pressable>
        </>
      )}
      {matching.length > 0 && (
        <>
          <Text style={s.heading}>{typed ? 'Matching' : 'Recent'}</Text>
          <View style={s.labels}>
            {matching.slice(0, expanded ? MOST_LABELS : FIRST_LABELS).map((label) => (
              <Chip
                ledgerStyle
                key={label}
                label={label}
                active={typed === label}
                onPress={() => pick(label)}
              />
            ))}
          </View>
        </>
      )}
      {!!loaded && !!typed && matching.length === 0 && <Text style={s.heading}>New label</Text>}
      {!expanded && matching.length > FIRST_LABELS && (
        <Pressable onPress={() => setExpanded(true)} accessibilityRole="button" style={withPressed(s.action)}>
          <Text style={s.link}>Show more</Text>
        </Pressable>
      )}
    </ModalSheet>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    input: {
      minHeight: 48,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontFamily: theme.font.body,
      fontSize: 15,
      borderRadius: theme.radius.lg,
      borderWidth: 1,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
      color: theme.colors.textPrimary,
    },
    heading: { ...FIELD_LABEL, marginTop: 12, marginBottom: 8 },
    labels: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    error: {
      marginTop: 12,
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.expenseText,
    },
    action: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    link: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
  })
);
