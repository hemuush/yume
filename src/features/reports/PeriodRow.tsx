import { useState } from 'react';
import { Pressable } from 'react-native';
import { Text } from '@/components/Text';
import { ActionSheet } from '@/components/ActionSheet';
import Feather from '@expo/vector-icons/Feather';
import {
  ReportWindow,
  periodShortLabel,
  windowLabel,
  windowRange,
  stepWindow,
  canStepWindowForward,
} from '@/lib/period';
import { theme } from '@/constants/theme';
import { SwipeView } from '@/components/SwipeView';
import { haptics } from '@/lib/haptics';
import { styles } from './reports.styles';
import { RangeSheet } from './RangeSheet';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';

const GRANULARITIES = [
  { key: 'month', label: 'Month', menuLabel: 'Month' },
  { key: 'year', label: 'Year', menuLabel: 'Year' },
  { key: 'custom', label: 'Custom', menuLabel: 'Custom range' },
] as const;

/**
 * Month / Year / Custom, folded into one button ("Month ▾"): the choice is made rarely, the period stepped often. Custom
 * opens a range sheet; Month and Year return to the current month or year. A white pill in the title row, on Reports
 * and on a category's page.
 */
export function PeriodTypeButton({
  cursor,
  onChange,
}: {
  cursor: ReportWindow;
  onChange: (c: ReportWindow) => void;
}) {
  const { accent } = useAccent();
  const [rangeOpen, setRangeOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pickGranularity = (g: (typeof GRANULARITIES)[number]['key']) => {
    if (g === 'custom') {
      haptics.tap();
      setRangeOpen(true);
    } else if (cursor.granularity !== g) {
      haptics.tap();
      onChange({ granularity: g, offset: 0 });
    }
  };
  const granLabel = GRANULARITIES.find((g) => g.key === cursor.granularity)?.label ?? 'Month';
  return (
    <>
      <Pressable
        onPress={() => {
          haptics.tap();
          setMenuOpen(true);
        }}
        style={withPressedTint(accent, styles.typeButton)}
        accessibilityRole="button"
        accessibilityLabel={`Period type: ${granLabel}. Change`}
      >
        <Text style={styles.typeText} numberOfLines={1}>
          {granLabel}
        </Text>
        <Feather name="chevron-down" size={14} color={theme.colors.ink} />
      </Pressable>
      <ActionSheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Show by"
        items={GRANULARITIES.map((g) => ({
          key: g.key,
          label: g.menuLabel,
          icon: cursor.granularity === g.key ? 'check-circle' : 'circle',
          onPress: () => pickGranularity(g.key),
        }))}
      />
      <RangeSheet
        visible={rangeOpen}
        initial={windowRange(cursor)}
        onClose={() => setRangeOpen(false)}
        onApply={(range) => {
          setRangeOpen(false);
          onChange({ granularity: 'custom', ...range });
        }}
      />
    </>
  );
}

/** ‹ Sept ›: tap an arrow or swipe to step the period. A custom range steps by its own length. */
export function PeriodStepper({
  cursor,
  onChange,
}: {
  cursor: ReportWindow;
  onChange: (c: ReportWindow) => void;
}) {
  const { accent } = useAccent();
  const fwd = canStepWindowForward(cursor);
  const change = (next: ReportWindow) => {
    haptics.tap();
    onChange(next);
  };
  return (
    <SwipeView
      style={styles.stepper}
      onStep={(dir) => onChange(stepWindow(cursor, dir))}
      canStepForward={fwd}
    >
      <Pressable
        onPress={() => change(stepWindow(cursor, -1))}
        hitSlop={4}
        style={withPressedTint(accent, styles.stepperArrow)}
        accessibilityRole="button"
        accessibilityLabel="Previous period"
      >
        <Feather name="chevron-left" size={18} color={theme.colors.textSecondary} />
      </Pressable>
      <Text
        style={styles.stepperLabel}
        adjustsFontSizeToFit
        numberOfLines={cursor.granularity === 'custom' ? undefined : 1}
      >
        {cursor.granularity === 'custom' ? windowLabel(cursor) : periodShortLabel(cursor)}
      </Text>
      <Pressable
        onPress={() => change(stepWindow(cursor, 1))}
        disabled={!fwd}
        hitSlop={4}
        style={withPressedTint(accent, [styles.stepperArrow, !fwd && styles.periodArrowOff])}
        accessibilityRole="button"
        accessibilityLabel="Next period"
        accessibilityState={{ disabled: !fwd }}
      >
        <Feather name="chevron-right" size={18} color={theme.colors.textSecondary} />
      </Pressable>
    </SwipeView>
  );
}
