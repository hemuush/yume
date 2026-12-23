import { ScaleButton } from '@/components/ScaleButton';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';

import { ModalSheet } from '@/components/ModalSheet';
import { theme } from '@/constants/theme';

import { themedStyles } from '@/theme/themedStyles';

export function ComparisonNote({ label, partial }: { label: string; partial: boolean }) {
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
        <Text style={s.note}>{label}</Text>
        <Feather name="info" size={14} color={theme.colors.textMuted} />
      </ScaleButton>
      <ModalSheet visible={open} onClose={() => setOpen(false)} title="About comparisons">
        <Text style={s.explanation}>
          {partial
            ? 'This period is still in progress. Changes compare what is recorded so far with the same number of days in the period before.'
            : 'Changes compare this selected period with the full previous period.'}
        </Text>
        <Text style={s.explanation}>
          A decrease is favourable for spending; an increase is favourable for income. All shares and totals
          follow your saved privacy setting.
        </Text>
      </ModalSheet>
    </>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    comparison: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 8 },
    note: {
      flex: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textMuted,
    },
    explanation: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 21,
      color: theme.colors.textSecondary,
      marginBottom: 14,
    },
  })
);
