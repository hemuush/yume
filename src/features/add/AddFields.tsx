import { Children } from 'react';
import { View, Pressable, ScrollView } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { Text } from '@/components/Text';
import { PersonWithBalance } from '@/db/people';
import { Account } from '@/types';
import { Chip } from '@/components/Chip';
import { SegmentedControl } from '@/components/SegmentedControl';
import { useAccent } from '@/theme/AccentContext';
import { haptics } from '@/lib/haptics';
import { PrimaryButton } from '@/components/PrimaryButton';
import { styles } from './add.styles';
import { withPressedTint } from '@/lib/pressed';
import { useStacked } from '@/hooks/useStacked';
import { formatMoney } from '@/lib/money';
import { hueFor } from '@/lib/hueFor';
import { personInitials } from '@/features/people/people.helpers';

/**
 * How far the dock's own small labels grow. The dock (details, number pad, Save) takes its height from the amount above it:
 * at the largest text sizes it covered the amount and the category picker completely.
 */
export const DOCK_FONT_SCALE = 1.3;

/** The number of controls per row depends on the viewport and text size. */
export function DetailBar({ children }: { children: React.ReactNode }) {
  const stacked = useStacked('normal');
  const controls = Children.toArray(children);
  return (
    <View style={styles.detailBar}>
      <View style={styles.detailControls}>{stacked ? controls.slice(0, 3) : controls}</View>
      {stacked && controls.length > 3 && <View style={styles.detailControls}>{controls.slice(3)}</View>}
    </View>
  );
}

/**
 * One item on the detail bar. Account, date and note hold usual values (one quiet tap to change);
 * Money back and Split are switches, filled when on.
 */
export function DetailChip({
  icon,
  label,
  muted,
  active,
  disabled,
  onPress,
  accessibilityLabel,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
  muted?: boolean;
  /** A chip that's a switch: on, it's filled and announced as checked. */
  active?: boolean;
  /** Can't be used with what's already chosen (Split alongside Money back): dimmed, in the same place. */
  disabled?: boolean;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const { accent } = useAccent();
  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      disabled={disabled}
      style={withPressedTint(accent, [
        styles.detailChip,
        active && styles.selectedControl,
        disabled && styles.detailChipDisabled,
      ])}
      accessibilityRole={active === undefined ? 'button' : 'switch'}
      accessibilityState={
        active === undefined ? { disabled: !!disabled } : { checked: active, disabled: !!disabled }
      }
      accessibilityLabel={accessibilityLabel}
    >
      <Feather
        name={icon}
        size={13}
        color={active ? theme.colors.textPrimary : theme.colors.home.secondaryText}
      />
      <Text
        maxFontSizeMultiplier={DOCK_FONT_SCALE}
        style={[styles.detailChipText, muted && styles.detailChipTextMuted]}
        numberOfLines={2}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function FriendFields({
  people,
  accounts,
  personId,
  setPersonId,
  friendSign,
  setFriendSign,
  friendAccountId,
  setFriendAccountId,
  onAddPerson,
}: {
  people: PersonWithBalance[];
  accounts: Account[];
  personId: string | null;
  setPersonId: (id: string) => void;
  friendSign: 1 | -1;
  setFriendSign: (s: 1 | -1) => void;
  friendAccountId: string | null;
  setFriendAccountId: (id: string | null) => void;
  /** Opens the new-person sheet right here, instead of sending you to Plan first. */
  onAddPerson: () => void;
}) {
  const { accent } = useAccent();
  if (people.length === 0) {
    return (
      <View style={styles.section}>
        <Text style={styles.label}>Person</Text>
        <Text style={[styles.hint, styles.hintFirst]}>Nobody here yet.</Text>
        <PrimaryButton title="Add a person" variant="secondary" onPress={onAddPerson} />
      </View>
    );
  }
  const picked = people.find((p) => p.id === personId);
  return (
    <>
      <View style={styles.section}>
        <Text style={styles.label}>Person</Text>
        {/* People as round avatars, in a row that slides; their balance says itself under the row. */}
        <ScrollView
          keyboardShouldPersistTaps="handled"
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.people}
        >
          {people.map((p) => {
            const on = personId === p.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => {
                  haptics.tap();
                  setPersonId(p.id);
                }}
                style={withPressedTint(accent, styles.person)}
                accessibilityRole="button"
                accessibilityLabel={p.name}
                accessibilityState={{ selected: on }}
              >
                <View style={[styles.avatarRing, on && { borderColor: accent }]}>
                  <View style={[styles.avatar, { backgroundColor: hueFor(p.id) }]}>
                    <Text maxFontSizeMultiplier={1.3} style={styles.avatarText}>
                      {personInitials(p.name)}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.personName, on && styles.personNameOn]} numberOfLines={1}>
                  {p.name}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={onAddPerson}
            style={withPressedTint(accent, styles.person)}
            accessibilityRole="button"
            accessibilityLabel="Add a person"
          >
            <View style={styles.avatarRing}>
              <View style={[styles.avatar, styles.avatarAdd]}>
                <Feather name="plus" size={20} color={theme.colors.textMuted} />
              </View>
            </View>
            <Text style={styles.personName}>Add</Text>
          </Pressable>
        </ScrollView>
        {picked && (
          <Text style={styles.hint}>
            {picked.balanceMinor > 0
              ? `${picked.name} owes you ${formatMoney(picked.balanceMinor)}`
              : picked.balanceMinor < 0
                ? `You owe ${picked.name} ${formatMoney(-picked.balanceMinor)}`
                : `You and ${picked.name} are settled`}
          </Text>
        )}
      </View>
      <View style={styles.section}>
        <SegmentedControl
          options={[
            { label: 'They owe more', value: 'owe' },
            { label: 'They repaid', value: 'repaid' },
          ]}
          value={friendSign === 1 ? 'owe' : 'repaid'}
          onChange={(v) => setFriendSign(v === 'owe' ? 1 : -1)}
        />
      </View>
      <View style={styles.section}>
        <Text style={styles.label}>Did money move?</Text>
        <View style={styles.chipRow}>
          <Chip
            ledgerStyle
            label="Balance only"
            active={friendAccountId === null}
            onPress={() => setFriendAccountId(null)}
          />
          {accounts.map((acc) => (
            <Chip
              ledgerStyle
              key={acc.id}
              label={acc.name}
              active={friendAccountId === acc.id}
              onPress={() => setFriendAccountId(acc.id)}
            />
          ))}
        </View>
        <Text style={styles.hint}>
          {friendAccountId ? 'Also recorded as an entry.' : 'Balance only. Not in Activity or Reports.'}
        </Text>
      </View>
    </>
  );
}
