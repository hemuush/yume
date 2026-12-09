import { View, Pressable, StyleSheet, Animated } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { openAddOfType } from '@/lib/openAdd';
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
  { type: 'expense', label: 'Add expense', icon: 'plus' },
  { type: 'income', label: 'Income', icon: 'arrow-down-left' },
  { type: 'transfer', label: 'Transfer', icon: 'repeat' },
];

/**
 * Quick entry shortcuts. Each opens Add with its entry type selected.
 */
function Action({ type, label, icon, stacked }: (typeof ACTIONS)[number] & { stacked: boolean }) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.98);
  const tone =
    type === 'expense' ? theme.colors.onCoral : type === 'income' ? theme.colors.incomeText : homeInk.link;
  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        void openAddOfType(type);
      }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={({ pressed }) => [
        styles.wrap,
        type === 'expense' ? styles.fillExpense : styles.fillSecondary,
        !stacked && type === 'expense' && styles.expenseWide,
        !stacked && type !== 'expense' && styles.equalWidth,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={type === 'expense' ? 'Add expense' : `Add ${label.toLowerCase()}`}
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
    row: { marginHorizontal: SCREEN.gutter, marginTop: 12, flexDirection: 'row', gap: 8 },
    stacked: { flexDirection: 'column' },
    // Three filled pills: the coral of the logo for spending, a green wash for income, the sky for transfers.
    wrap: { minWidth: 0, borderRadius: 18 },
    fillExpense: {
      backgroundColor: theme.colors.coral,
      ...theme.shadow.coral,
    },
    // The main action is the widest: 1.5 parts to the others' 1.
    expenseWide: { flex: 1.5 },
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
