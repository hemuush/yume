import { ScaleButton } from '@/components/ScaleButton';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { openAddOfType } from '@/lib/openAdd';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { themedStyles } from '@/theme/themedStyles';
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

/** "Add expense" is this many times as wide as Income or Transfer. */
const MAIN_SHARE = 1.7;

function useActionLayout() {
  const stacked = useStacked();
  const { width, fontScale } = useWindowDimensions();
  const side = (width - 2 * SCREEN.gutter - 16) / (MAIN_SHARE + 2);
  // "Add expense" keeps its one line: where the button has no room for both, its plus goes.
  return { stacked, showMainIcon: stacked || side * MAIN_SHARE >= 36 + 95 * Math.max(1, fontScale) };
}

function Action({
  type,
  label,
  icon,
  stacked,
  showIcon,
}: (typeof ACTIONS)[number] & { stacked: boolean; showIcon: boolean }) {
  const main = type === 'expense';
  const tone = main ? theme.colors.onCoral : theme.colors.textPrimary;
  return (
    <ScaleButton
      onPress={() => {
        haptics.tap();
        void openAddOfType(type);
      }}
      style={[
        styles.wrap,
        main && styles.fillExpense,
        !stacked && (main ? styles.expenseWide : styles.sideWide),
      ]}
      accessibilityRole="button"
      accessibilityLabel={main ? 'Add expense' : `Add ${label.toLowerCase()}`}
    >
      {/* Income and Transfer are outlined, as tall as the coral button. */}
      <View style={[styles.action, !main && styles.outlined]}>
        {showIcon && <Feather name={icon} size={main ? 18 : 17} color={tone} />}
        <Text style={[styles.label, main && styles.labelMain, { color: tone }]}>{label}</Text>
      </View>
    </ScaleButton>
  );
}

/** Quick entry shortcuts. Each opens Add with its entry type selected. */
export function HeroActions() {
  const { stacked, showMainIcon } = useActionLayout();
  return (
    <View style={[styles.row, stacked && styles.stacked]}>
      {ACTIONS.map((a) => (
        <Action key={a.type} {...a} stacked={stacked} showIcon={a.type === 'expense' ? showMainIcon : true} />
      ))}
    </View>
  );
}

export function HeroActionsSkeleton() {
  const { stacked, showMainIcon } = useActionLayout();
  return (
    <View
      style={[styles.row, stacked && styles.stacked]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {ACTIONS.map(({ type }) => (
        <View
          key={type}
          style={[styles.wrap, !stacked && (type === 'expense' ? styles.expenseWide : styles.sideWide)]}
        >
          <View style={[styles.action, type !== 'expense' && styles.outlined]}>
            {(type === 'expense' ? showMainIcon : true) && <View style={styles.chip} />}
            <View style={styles.placeholderLabel} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { marginHorizontal: SCREEN.gutter, marginTop: 8, flexDirection: 'row', gap: 8 },
    stacked: { flexDirection: 'column' },
    // One coral pill for spending; Income and Transfer stand beside it as outlined pills.
    wrap: { minWidth: 0, borderRadius: theme.radius.pill },
    fillExpense: { backgroundColor: theme.colors.coral },
    expenseWide: { flex: MAIN_SHARE },
    sideWide: { flex: 1 },
    outlined: { borderWidth: 1, borderColor: theme.colors.borderSoft, borderRadius: theme.radius.pill },
    chip: {
      width: 16,
      height: 16,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceAlt,
    },
    placeholderLabel: {
      width: 44,
      height: 10,
      borderRadius: 5,
      backgroundColor: theme.colors.surfaceAlt,
    },
    // One slim line, icon beside its name.
    action: {
      minHeight: 46,
      paddingHorizontal: 6,
      paddingVertical: 6,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    },
    label: {
      fontFamily: theme.font.bodyMedium,
      flexShrink: 1,
      textAlign: 'center',
      fontSize: 13,
    },
    labelMain: { fontFamily: theme.font.bodyBold, fontSize: 15 },
  })
);
