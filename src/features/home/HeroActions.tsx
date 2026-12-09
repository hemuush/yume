import { View, Pressable, StyleSheet, Animated } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { useState } from 'react';
import { openAddOfType } from '@/lib/openAdd';
import { RepeatEntrySheet } from './RepeatEntrySheet';
import { useSchemeVersion } from '@/theme/SchemeBoundary';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { haptics } from '@/lib/haptics';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from './homeInk';
import { SCREEN } from '@/components/screenStyles';
import { useStacked } from '@/hooks/useStacked';

const ACTIONS: {
  type: 'expense' | 'income' | 'transfer';
  label: string;
  icon: React.ComponentProps<typeof Feather>['name'];
}[] = [
  { type: 'expense', label: 'Expense', icon: 'arrow-up-right' },
  { type: 'income', label: 'Income', icon: 'arrow-down-left' },
  { type: 'transfer', label: 'Transfer', icon: 'repeat' },
];

/**
 * Quick entry shortcuts. Each opens Add with its entry type selected.
 */
function Action({
  type,
  label,
  icon,
  stacked,
  onLongPress,
}: (typeof ACTIONS)[number] & { stacked: boolean; onLongPress?: () => void }) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.98);
  const tone =
    type === 'expense' ? theme.colors.onCoral : type === 'income' ? theme.colors.incomeText : homeInk.link;
  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        void openAddOfType(type);
      }}
      onLongPress={onLongPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={({ pressed }) => [
        styles.wrap,
        type === 'expense' ? styles.fillExpense : styles.fillSecondary,
        !stacked && styles.equalWidth,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={type === 'expense' ? 'Add expense' : `Add ${label.toLowerCase()}`}
      accessibilityHint={onLongPress ? 'Long-press to log a recent entry again' : undefined}
      accessibilityActions={onLongPress ? [{ name: 'logAgain', label: 'Log again' }] : undefined}
      onAccessibilityAction={
        onLongPress
          ? (event) => {
              if (event.nativeEvent.actionName === 'logAgain') onLongPress();
            }
          : undefined
      }
    >
      <Animated.View style={[styles.action, animatedStyle]}>
        <Feather name={icon} size={18} color={tone} />
        <Text style={[styles.label, { color: tone }]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export function HeroActions() {
  const stacked = useStacked();
  const schemeVersion = useSchemeVersion();
  // Long-press Expense: the "Log again" sheet, the person's most repeated entries saved for today in one tap.
  const [repeatVisible, setRepeatVisible] = useState(false);
  return (
    <>
      <View style={[styles.row, stacked && styles.stacked]}>
        {ACTIONS.map((a) => (
          <Action
            key={a.type}
            {...a}
            stacked={stacked}
            onLongPress={
              a.type === 'expense'
                ? () => {
                    haptics.tap();
                    setRepeatVisible(true);
                  }
                : undefined
            }
          />
        ))}
      </View>
      <RepeatEntrySheet key={schemeVersion} visible={repeatVisible} onClose={() => setRepeatVisible(false)} />
    </>
  );
}

export function HeroActionsSkeleton() {
  const stacked = useStacked();
  return (
    <View
      style={[styles.row, stacked && styles.stacked]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {ACTIONS.map(({ type }) => (
        <View key={type} style={[styles.wrap, !stacked && styles.equalWidth]}>
          <View style={styles.action}>
            <View style={styles.chip} />
            <View style={styles.placeholderLabel} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { marginHorizontal: SCREEN.gutter, marginTop: 12, flexDirection: 'row', gap: 8 },
    stacked: { flexDirection: 'column' },
    // Three filled pills: the coral of the logo for spending, a green wash for income, the sky for transfers.
    wrap: { minWidth: 0, borderRadius: 18 },
    fillExpense: { backgroundColor: theme.colors.coral },
    fillSecondary: {
      backgroundColor: theme.colors.home.surface,
      borderColor: theme.colors.home.edge,
      borderWidth: StyleSheet.hairlineWidth,
    },
    equalWidth: { flex: 1 },
    chip: {
      width: 30,
      height: 30,
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.control,
    },
    pressed: { opacity: theme.opacity.pressed },
    placeholderLabel: {
      width: 44,
      height: 10,
      borderRadius: 5,
      backgroundColor: theme.colors.home.control,
    },
    // One slim line, icon beside its name, so the three shortcuts take less of the first screen.
    action: {
      minHeight: 48,
      paddingHorizontal: 6,
      paddingVertical: 6,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    label: {
      fontFamily: theme.font.bodyBold,
      flexShrink: 1,
      fontSize: 14,
    },
  })
);
