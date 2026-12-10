import { View, Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { PANEL_ENTER } from '@/lib/animation';
import Feather from '@expo/vector-icons/Feather';
import { Text, TextInput } from '@/components/Text';
import { theme } from '@/constants/theme';
import { withPressed } from '@/lib/pressed';
import { SCREEN } from '@/components/screenStyles';
import { useAccent } from '@/theme/AccentContext';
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
 * Profile's personal card, with an explicit edit action and an inline name form.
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
  const { accent, onAccent } = useAccent();
  const stacked = useStacked();

  return (
    <View style={local.card}>
      <View style={[local.row, stacked && local.rowStacked]}>
        <View
          style={[local.avatar, { backgroundColor: accent }]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={name?.trim() ? `${name.trim()}’s avatar` : 'Your avatar'}
        >
          <Text style={[local.avatarInitial, { color: onAccent }]}>
            {(name?.trim().charAt(0) || 'Y').toUpperCase()}
          </Text>
        </View>
        <View style={[local.text, stacked && local.textStacked]}>
          <Text style={local.name} numberOfLines={stacked ? undefined : 2}>
            {name || 'Add your name'}
          </Text>
          <Text style={local.sub}>{memberSince ? `Member since ${memberSince}` : 'On this device'}</Text>
        </View>
        {!editing && (
          <Pressable
            onPress={onStartEdit}
            accessibilityRole="button"
            accessibilityLabel={name ? 'Edit profile name' : 'Add your name'}
            style={withPressed(local.editPill)}
          >
            <Feather name="edit-2" size={14} color={theme.colors.textPrimary} />
            {!name && <Text style={local.editText}>Add</Text>}
          </Pressable>
        )}
      </View>
      {editing && (
        <Animated.View entering={PANEL_ENTER} style={local.editForm}>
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
        </Animated.View>
      )}
    </View>
  );
}

const local = themedStyles(() =>
  StyleSheet.create({
    // The identity as a card: a round avatar, the name large with the year under it, and a labelled Edit pill.
    card: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 4,
      marginBottom: 2,
      padding: 10,
      borderRadius: 24,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    rowStacked: { flexWrap: 'wrap', rowGap: 10 },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      // A circular View's background can render clipped to a stale layout on Android.
      overflow: 'hidden',
    },
    avatarInitial: { fontFamily: theme.font.roundedBold, fontSize: 20 },
    text: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 2 },
    textStacked: { flexBasis: '65%' },
    name: { fontFamily: theme.font.bodyBold, fontSize: 17, color: theme.colors.textPrimary },
    sub: { fontFamily: theme.font.body, fontSize: 12.5, color: theme.colors.textMuted },
    editPill: {
      minHeight: theme.accessibility.minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 14,
      minWidth: theme.accessibility.minTouchTarget,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.home.control,
    },
    editText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    editForm: { marginTop: 12, gap: 8 },
    inputLabel: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textSecondary },
    editActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    editAction: { flexGrow: 1, flexBasis: 110 },
  })
);
