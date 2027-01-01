import { View, Pressable, StyleSheet } from 'react-native';
import { SolidFade } from '@/components/SolidFade';
import Feather from '@expo/vector-icons/Feather';
import { Text, TextInput } from '@/components/Text';
import { theme } from '@/constants/theme';
import { initialOf } from '@/lib/initial';
import { withPressed } from '@/lib/pressed';
import { SCREEN } from '@/components/screenStyles';
import { PrimaryButton } from '@/components/PrimaryButton';
import { styles } from './profile.styles';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

interface Props {
  name: string | null;
  memberSince: number | null;
  editing: boolean;
  draft: string;
  onDraftChange: (v: string) => void;
  onStartEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
  saving?: boolean;
}

/**
 * Whose Yume this is: an initial in a thin ring, the name and since when, with an explicit edit action and an inline name form.
 */
export function ProfileIdentity({
  name,
  memberSince,
  editing,
  draft,
  onDraftChange,
  onStartEdit,
  onSave,
  onCancel,
  saving = false,
}: Props) {
  const stacked = useStacked();

  return (
    <View style={local.card}>
      <View style={[local.row, stacked && local.rowStacked]}>
        <View
          style={local.avatar}
          accessible
          accessibilityRole="image"
          accessibilityLabel={name?.trim() ? `${name.trim()}’s avatar` : 'Your avatar'}
        >
          <Text style={local.avatarInitial}>{initialOf(name) || 'Y'}</Text>
        </View>
        <View style={[local.text, stacked && local.textStacked]}>
          <Text style={local.name} numberOfLines={stacked ? undefined : 2}>
            {name || 'Add your name'}
          </Text>
          {memberSince !== null && <Text style={local.sub}>Member since {memberSince}</Text>}
        </View>
        {!editing && (
          <Pressable
            onPress={onStartEdit}
            accessibilityRole="button"
            accessibilityLabel={name ? 'Edit profile name' : 'Add your name'}
            style={withPressed(local.editPill)}
          >
            <Feather name="edit-2" size={17} color={theme.colors.textSecondary} />
            {!name && <Text style={local.editText}>Add</Text>}
          </Pressable>
        )}
      </View>
      {editing && (
        <SolidFade style={local.editForm}>
          <Text style={local.inputLabel}>Your name</Text>
          <TextInput
            accessibilityLabel="Your name"
            style={styles.nameInput}
            value={draft}
            onChangeText={onDraftChange}
            placeholder="Your name"
            placeholderTextColor={theme.colors.textMuted}
            maxLength={40}
            autoCapitalize="words"
            autoFocus
            editable={!saving}
            returnKeyType="done"
            onSubmitEditing={onSave}
          />
          <View style={local.editActions}>
            <PrimaryButton
              title="Cancel"
              compact
              variant="secondary"
              onPress={onCancel}
              disabled={saving}
              style={local.editAction}
            />
            <PrimaryButton
              title="Save name"
              compact
              onPress={onSave}
              loading={saving}
              style={local.editAction}
            />
          </View>
        </SolidFade>
      )}
    </View>
  );
}

const local = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      marginVertical: 0,
    },
    row: { flexDirection: 'row', alignItems: 'center', columnGap: 12 },
    rowStacked: { flexWrap: 'wrap', rowGap: 10 },
    // The logo's sky, as everything chosen: this is you.
    avatar: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: theme.colors.picked,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarInitial: { fontFamily: theme.font.bodyMedium, fontSize: 17, color: theme.colors.onPicked },
    text: { flex: 1, minWidth: 0, justifyContent: 'center' },
    textStacked: { flexBasis: '65%' },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    sub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    editPill: {
      minHeight: theme.accessibility.minTouchTarget,
      minWidth: theme.accessibility.minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 6,
    },
    editText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    editForm: { marginTop: 8, gap: 6 },
    inputLabel: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textSecondary },
    editActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    editAction: { flexGrow: 1, flexBasis: 110 },
  })
);
