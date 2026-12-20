import { ScaleButton } from '@/components/ScaleButton';
import { useState } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';

import { ModalSheet } from '@/components/ModalSheet';
import { theme } from '@/constants/theme';

import { SegmentedControl } from '@/components/SegmentedControl';
import { themedStyles } from '@/theme/themedStyles';

/** Spending or income: a small pill switch at the start of the breakdown card's heading row. */
export function FlowSwitch({
  flow,
  onFlow,
}: {
  flow: 'expense' | 'income';
  onFlow: (value: 'expense' | 'income') => void;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    <View style={[s.flow, { minWidth: Math.round(172 * Math.min(1.3, Math.max(1, fontScale))) }]}>
      <SegmentedControl
        options={[
          { label: 'Spending', value: 'expense' as const },
          { label: 'Income', value: 'income' as const },
        ]}
        value={flow}
        onChange={onFlow}
        compact
      />
    </View>
  );
}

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
      style={s.group}
    >
      <Feather name="tag" size={15} color={theme.colors.link} />
      <Text style={s.groupText}>Labels</Text>
    </ScaleButton>
  );
}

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
            ? 'This period is still in progress. Changes compare the amount recorded so far with the full previous period. They do not predict the final total.'
            : 'Changes compare this selected period with the full previous period.'}
        </Text>
        <Text style={s.explanation}>
          A decrease is favourable for spending; an increase is favourable for income. Small changes are left
          unmarked. All shares and totals follow your saved privacy setting.
        </Text>
        <Text style={s.explanation}>
          The “What changed?” insight inside a category compares matching days instead. Its amount can differ
          from this full-period comparison.
        </Text>
      </ModalSheet>
    </>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    flow: { flexShrink: 1 },
    group: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.tray,
    },
    groupText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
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
