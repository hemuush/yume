import { ScaleButton } from '@/components/ScaleButton';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { openAddOfType } from '@/lib/openAdd';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { themedValue } from '@/theme/themedStyles';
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

const HEIGHT = 46;
const GAP = 8;
/** The main action is half as wide again as the other two. */
const MAIN_SHARE = 1.5;

/** Where the drop of an added expense sets off, in the row's own coordinates: the plus on Add expense. */
export function addButtonPlus(contentWidth: number, stacked: boolean) {
  const inner = contentWidth - 2 * SCREEN.gutter;
  const width = stacked ? inner : ((inner - 2 * GAP) * MAIN_SHARE) / (MAIN_SHARE + 2);
  return { x: SCREEN.gutter + width * (stacked ? 0.4 : 0.2), y: HEIGHT / 2 };
}

function useActionLayout() {
  const stacked = useStacked();
  const { width, fontScale } = useWindowDimensions();
  // Preserve the label when the two narrower buttons have no room for a glyph.
  const secondaryWidth = (width - 2 * SCREEN.gutter - 2 * GAP) / (MAIN_SHARE + 2);
  return { stacked, showIcons: stacked || secondaryWidth >= 34 + 55 * Math.max(1, fontScale) };
}
function Action({
  type,
  label,
  icon,
  stacked,
  showIcons,
}: (typeof ACTIONS)[number] & ReturnType<typeof useActionLayout>) {
  const tone = type === 'expense' ? theme.colors.onCoral : theme.colors.textPrimary;
  return (
    <ScaleButton
      onPress={() => {
        haptics.tap();
        void openAddOfType(type);
      }}
      style={[
        styles.wrap,
        type === 'expense' ? styles.fillExpense : styles.fill,
        !stacked && type === 'expense' && styles.expenseWide,
        !stacked && type !== 'expense' && styles.equalWidth,
      ]}
      accessibilityRole="button"
      accessibilityLabel={type === 'expense' ? 'Add expense' : `Add ${label.toLowerCase()}`}
    >
      <View style={styles.action}>
        {(type === 'expense' || showIcons) && (
          <Feather name={icon} size={type === 'expense' ? 19 : 16} color={tone} />
        )}
        <Text style={[styles.label, type === 'expense' && styles.labelMain, { color: tone }]}>{label}</Text>
      </View>
    </ScaleButton>
  );
}

/** Quick entry shortcuts. Each opens Add with its entry type selected. */
export function HeroActions() {
  const { stacked, showIcons } = useActionLayout();
  return (
    <View style={[styles.row, stacked && styles.stacked]}>
      {ACTIONS.map((a) => (
        <Action key={a.type} {...a} stacked={stacked} showIcons={showIcons} />
      ))}
    </View>
  );
}

export function HeroActionsSkeleton() {
  const { stacked, showIcons } = useActionLayout();
  return (
    <View
      style={[styles.row, stacked && styles.stacked]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {ACTIONS.map(({ type }) => (
        <View
          key={type}
          style={[styles.wrap, !stacked && (type === 'expense' ? styles.expenseWide : styles.equalWidth)]}
        >
          <View style={styles.action}>
            {(type === 'expense' || showIcons) && <View style={styles.chip} />}
            <View style={styles.placeholderLabel} />
          </View>
        </View>
      ))}
    </View>
  );
}

// Drawn at the design's own measures, not through the app's density scale.
const styles = themedValue(() =>
  StyleSheet.create({
    row: { marginHorizontal: SCREEN.gutter, flexDirection: 'row', gap: GAP },
    stacked: { flexDirection: 'column' },
    // The logo's coral for spending, the one bright thing on Home; white for the other two.
    wrap: { minWidth: 0, borderRadius: 18 },
    fillExpense: { backgroundColor: theme.colors.coral },
    // The main action is the widest.
    expenseWide: { flex: MAIN_SHARE },
    fill: { backgroundColor: theme.colors.home.surface },
    equalWidth: { flex: 1 },
    chip: {
      width: 16,
      height: 16,
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.control,
    },
    placeholderLabel: {
      width: 44,
      height: 10,
      borderRadius: 5,
      backgroundColor: theme.colors.home.control,
    },
    // One slim line, icon beside its name, so the three shortcuts take less of the first screen.
    action: {
      minHeight: HEIGHT,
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
