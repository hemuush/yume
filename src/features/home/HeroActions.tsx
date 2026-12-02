import { View, Pressable, StyleSheet, Animated } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { pushOnce } from '@/lib/pushOnce';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { haptics } from '@/lib/haptics';
import { themedStyles } from '@/theme/themedStyles';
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
function Action({ type, label, icon, stacked }: (typeof ACTIONS)[number] & { stacked: boolean }) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.96);
  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        pushOnce(`/add-transaction?type=${type}`);
      }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={({ pressed }) => [styles.wrap, !stacked && styles.equalWidth, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={type === 'expense' ? 'Add expense' : `Add ${label.toLowerCase()}`}
    >
      <Animated.View style={[styles.action, animatedStyle]}>
        <View style={styles.chip}>
          <Feather
            name={icon}
            size={16}
            color={type === 'expense' ? theme.colors.coral : theme.colors.link}
          />
        </View>
        <Text style={styles.label}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export function HeroActions() {
  const stacked = useStacked();
  return (
    <View style={[styles.row, stacked && styles.stacked]}>
      {ACTIONS.map((a) => (
        <Action key={a.type} {...a} stacked={stacked} />
      ))}
    </View>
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
    row: { marginHorizontal: SCREEN.gutter, marginTop: 14, flexDirection: 'row', gap: 8 },
    stacked: { flexDirection: 'column' },
    // Three soft pills: the logo's sky behind, the coral only on Expense's arrow.
    wrap: {
      minWidth: 0,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.home.control,
    },
    equalWidth: { flex: 1 },
    chip: { width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
    pressed: { backgroundColor: theme.colors.home.pressed },
    placeholderLabel: {
      width: 44,
      height: 10,
      borderRadius: 5,
      backgroundColor: theme.colors.home.edge,
    },
    action: {
      minHeight: 44,
      paddingHorizontal: 8,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    label: {
      fontFamily: theme.font.bodyMedium,
      flexShrink: 1,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
  })
);
