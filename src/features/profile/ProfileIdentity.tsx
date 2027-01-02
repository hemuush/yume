import { View, StyleSheet } from 'react-native';
import { SolidFade } from '@/components/SolidFade';
import { Text, TextInput } from '@/components/Text';
import { theme } from '@/constants/theme';
import { initialOf } from '@/lib/initial';
import { SCREEN } from '@/components/screenStyles';
import { AddButton } from '@/components/AddButton';
import { HeaderIconButton } from '@/components/AppHeader';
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
 * Whose Yume this is: an initial on a sky disc, the name and since when, with an edit button and an inline name form.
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
        {!editing &&
          (name ? (
            <HeaderIconButton icon="edit-2" label="Edit profile name" onPress={onStartEdit} />
          ) : (
            <AddButton label="Add" accessibilityLabel="Add your name" onPress={onStartEdit} />
          ))}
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
    // Over the soft light of the figure below, which reaches up to here.
    card: { marginHorizontal: SCREEN.gutter, zIndex: 1 },
    row: { flexDirection: 'row', alignItems: 'center', columnGap: 14 },
    rowStacked: { flexWrap: 'wrap', rowGap: 10 },
    // The logo's sky, as everything chosen: this is you.
    avatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: theme.colors.picked,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarInitial: { fontFamily: theme.font.bodyBold, fontSize: 19, color: theme.colors.onPicked },
    text: { flex: 1, minWidth: 0, justifyContent: 'center' },
    textStacked: { flexBasis: '65%' },
    // The page starts with whose it is: a step above a row's title.
    name: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      lineHeight: 22,
      color: theme.colors.textPrimary,
    },
    sub: {
      marginTop: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
    },
    editForm: { marginTop: 8, gap: 6 },
    inputLabel: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textSecondary },
    editActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    editAction: { flexGrow: 1, flexBasis: 110 },
  })
);
