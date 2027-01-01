import { useState } from 'react';
import { View, Pressable } from 'react-native';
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
import { Chip } from '@/components/Chip';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { useStacked } from '@/hooks/useStacked';
import { FoldChevron } from '@/components/FoldChevron';

const GRANULARITIES = [
  { key: 'month', label: 'Month', menuLabel: 'Month' },
  { key: 'year', label: 'Year', menuLabel: 'Year' },
  { key: 'custom', label: 'Custom', menuLabel: 'Custom range' },
] as const;

/**
 * The period switcher: ‹ September 2026 › (tap or swipe), plus a Month ▾ button for Month / Year / Custom.
 * Custom opens a range sheet and its arrows step by the range's length; Month and Year return to the current
 * month or year.
 */
export function PeriodRow({
  cursor,
  onChange,
}: {
  cursor: ReportWindow;
  onChange: (c: ReportWindow) => void;
}) {
  const { accent } = useAccent();
  const stacked = useStacked();
  const [rangeOpen, setRangeOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const fwd = canStepWindowForward(cursor);
  const change = (next: ReportWindow) => {
    haptics.tap();
    onChange(next);
  };
  const pickGranularity = (g: (typeof GRANULARITIES)[number]['key']) => {
    if (g === 'custom') {
      haptics.tap();
      setRangeOpen(true);
    } else if (cursor.granularity !== g) {
      change({ granularity: g, offset: 0 });
    }
  };
  const granLabel = GRANULARITIES.find((g) => g.key === cursor.granularity)?.label ?? 'Month';
  return (
    <View style={[styles.periodRow, stacked && { flexDirection: 'column', alignItems: 'stretch' }]}>
      {/* A drag anywhere on the pill follows the finger and steps the period, like its chevrons. The drag
          ticks for itself, so it changes the period directly. */}
      <SwipeView
        style={[styles.periodPill, stacked && { flex: 0 }]}
        onStep={(dir) => onChange(stepWindow(cursor, dir))}
        canStepForward={fwd}
      >
        <Pressable
          onPress={() => change(stepWindow(cursor, -1))}
          hitSlop={4}
          style={withPressedTint(accent, [styles.periodArrow])}
          accessibilityRole="button"
          accessibilityLabel="Previous period"
        >
          <Feather name="chevron-left" size={18} color={theme.colors.textSecondary} />
        </Pressable>
        <Text numberOfLines={stacked ? undefined : 2} style={styles.periodLabel}>
          {windowLabel(cursor)}
        </Text>
        <Pressable
          onPress={() => change(stepWindow(cursor, 1))}
          disabled={!fwd}
          hitSlop={4}
          style={withPressedTint(accent, [styles.periodArrow, !fwd && styles.periodArrowOff])}
          accessibilityRole="button"
          accessibilityLabel="Next period"
          accessibilityState={{ disabled: !fwd }}
        >
          <Feather name="chevron-right" size={18} color={theme.colors.textSecondary} />
        </Pressable>
      </SwipeView>
      {/* Month / Year / Custom, folded into one button: the choice is made rarely, the period stepped often. */}
      <Pressable
        onPress={() => {
          haptics.tap();
          setMenuOpen(true);
        }}
        style={withPressedTint(accent, [styles.granChip, stacked && { justifyContent: 'center' }])}
        accessibilityRole="button"
        accessibilityLabel={`Period type: ${granLabel}. Change`}
      >
        <Text style={styles.granChipText}>{granLabel}</Text>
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
    </View>
  );
}

/**
 * Reports' period type as three chips (Month, Year, Custom). Custom opens the range sheet; Month and Year
 * return to the current month or year.
 */
export function GranularityTray({
  cursor,
  onChange,
}: {
  cursor: ReportWindow;
  onChange: (c: ReportWindow) => void;
}) {
  const [rangeOpen, setRangeOpen] = useState(false);
  const value = cursor.granularity;
  return (
    <>
      <View style={styles.tray}>
        {GRANULARITIES.map(({ key, label }) => (
          <Chip
            key={key}
            label={label}
            active={value === key}
            onPress={() => {
              // On a custom range already, tapping Custom again picks other dates.
              if (key !== 'custom' && key === value) return;
              haptics.tap();
              if (key === 'custom') setRangeOpen(true);
              else onChange({ granularity: key, offset: 0 });
            }}
          />
        ))}
      </View>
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

/** Tap the label to change the period type, or swipe to step the period. */
export function PeriodStepper({
  cursor,
  expanded,
  onToggle,
  onChange,
}: {
  cursor: ReportWindow;
  expanded: boolean;
  onToggle: () => void;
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Choose period type"
        accessibilityState={{ expanded }}
        accessibilityValue={{ text: windowLabel(cursor) }}
        style={withPressedTint(accent, styles.returnPeriod)}
        onPress={() => {
          haptics.tap();
          onToggle();
        }}
      >
        <Text
          style={styles.stepperLabel}
          adjustsFontSizeToFit
          numberOfLines={cursor.granularity === 'custom' ? undefined : 1}
        >
          {cursor.granularity === 'custom' ? windowLabel(cursor) : periodShortLabel(cursor)}
        </Text>
        <FoldChevron open={expanded} size={14} color={theme.colors.textSecondary} />
      </Pressable>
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
