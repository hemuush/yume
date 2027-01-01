import { ScaleButton } from '@/components/ScaleButton';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { ModalSheet } from '@/components/ModalSheet';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

export function ExpenseLabelsButton({
  flow,
  onLabels,
}: {
  flow: 'expense' | 'income';
  onLabels: () => void;
}) {
  if (flow !== 'expense') return null;
  return (
    <ScaleButton
      accessibilityRole="button"
      accessibilityLabel="Explore expense labels"
      onPress={onLabels}
      hitSlop={{ top: 4, bottom: 4 }}
      style={s.group}
    >
      <Feather name="tag" size={15} color={theme.colors.link} />
      <Text style={s.groupText}>Labels</Text>
    </ScaleButton>
  );
}

export function ComparisonNote({
  label,
  partial,
  sameDays = false,
}: {
  label: string;
  partial: boolean;
  /** Both periods counted to the same day. */
  sameDays?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ScaleButton
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}. About comparisons`}
        // Drawn 36 tall; the touch area is 44.
        hitSlop={{ top: 4, bottom: 4 }}
        style={s.comparison}
      >
        <Feather name="info" size={14} color={theme.colors.textSecondary} />
        <Text style={s.note}>{label}</Text>
      </ScaleButton>
      <ModalSheet visible={open} onClose={() => setOpen(false)} title="About comparisons">
        <Text style={s.explanation}>
          {sameDays
            ? 'This period isn’t over: each change sets it against the same number of days in the period before.'
            : partial
              ? 'This period isn’t over: each change sets what you have recorded so far against the whole period before.'
              : 'Each change is against the whole period before.'}
        </Text>
        <Text style={s.explanation}>Green is less spent or more earned; red is the other way round.</Text>
      </ModalSheet>
    </>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    group: {
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: 6,
      paddingHorizontal: 14,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surface,
    },
    groupText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    comparison: {
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    note: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
    },
    explanation: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
      marginBottom: theme.space.group,
    },
  })
);
