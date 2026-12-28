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

function useActionLayout() {
  const stacked = useStacked();
  const { width, fontScale } = useWindowDimensions();
  const part = (width - 2 * SCREEN.gutter - 16) / 3.5;
  const text = Math.max(1, fontScale);
  // Each label keeps its one line: where a button has no room for both, its glyph goes ("Add expense" is 93 dp wide).
  return {
    stacked,
    showMainIcon: stacked || part * 1.5 >= 36 + 95 * text,
    showIcons: stacked || part >= 34 + 55 * text,
  };
}

function Action({
  type,
  label,
  icon,
  stacked,
  showIcon,
}: (typeof ACTIONS)[number] & { stacked: boolean; showIcon: boolean }) {
  const tone =
    type === 'expense'
      ? theme.colors.onCoral
      : type === 'income'
        ? theme.colors.incomeText
        : theme.colors.link;
  return (
    <ScaleButton
      onPress={() => {
        haptics.tap();
        void openAddOfType(type);
      }}
      style={[
        styles.wrap,
        type === 'expense' ? styles.fillExpense : type === 'income' ? styles.fillIncome : styles.fillTransfer,
        !stacked && type === 'expense' && styles.expenseWide,
        !stacked && type !== 'expense' && styles.equalWidth,
      ]}
      accessibilityRole="button"
      accessibilityLabel={type === 'expense' ? 'Add expense' : `Add ${label.toLowerCase()}`}
    >
      <View style={styles.action}>
        {showIcon && <Feather name={icon} size={type === 'expense' ? 19 : 16} color={tone} />}
        <Text style={[styles.label, type === 'expense' && styles.labelMain, { color: tone }]}>{label}</Text>
      </View>
    </ScaleButton>
  );
}

/** Quick entry shortcuts. Each opens Add with its entry type selected. */
export function HeroActions() {
  const { stacked, showMainIcon, showIcons } = useActionLayout();
  return (
    <View style={[styles.row, stacked && styles.stacked]}>
      {ACTIONS.map((a) => (
        <Action
          key={a.type}
          {...a}
          stacked={stacked}
          showIcon={a.type === 'expense' ? showMainIcon : showIcons}
        />
      ))}
    </View>
  );
}

export function HeroActionsSkeleton() {
  const { stacked, showMainIcon, showIcons } = useActionLayout();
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
            {(type === 'expense' ? showMainIcon : showIcons) && <View style={styles.chip} />}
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
    // Three filled pills: the coral of the logo for spending, mint for income and sky for transfers.
    wrap: { minWidth: 0, borderRadius: theme.radius.xl },
    fillExpense: {
      backgroundColor: theme.colors.coral,
      ...theme.shadow.coral,
    },
    // The main action is the widest: 1.5 parts to the others' 1.
    expenseWide: { flex: 1.5 },
    fillIncome: { backgroundColor: theme.colors.secondaryTint },
    fillTransfer: { backgroundColor: theme.colors.primaryTint },
    equalWidth: { flex: 1 },
    chip: {
      width: 16,
      height: 16,
      borderRadius: theme.radius.md,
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
