import { ScaleButton } from '@/components/ScaleButton';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { openAddOfType } from '@/lib/openAdd';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { themedStyles } from '@/theme/themedStyles';
import { HOME_CARD } from '@/components/screenStyles';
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

/** How wide Income and Transfer are beside the main button, at the normal text size. */
const SIDE = 72;

function useActionLayout() {
  const stacked = useStacked();
  const { width, fontScale } = useWindowDimensions();
  const side = SIDE * Math.max(1, fontScale);
  const main = width - 2 * HOME_CARD.gutter - 2 * side - 16;
  // "Add expense" keeps its one line: where the button has no room for both, its plus goes.
  return {
    stacked,
    side: stacked ? undefined : side,
    showMainIcon: stacked || main >= 36 + 95 * Math.max(1, fontScale),
  };
}

function Action({
  type,
  label,
  icon,
  stacked,
  side,
  showIcon,
}: (typeof ACTIONS)[number] & { stacked: boolean; side?: number; showIcon: boolean }) {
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
        !stacked && (main ? styles.expenseWide : { width: side }),
      ]}
      accessibilityRole="button"
      accessibilityLabel={main ? 'Add expense' : `Add ${label.toLowerCase()}`}
    >
      {/* Income and Transfer are an icon over a word; stacked at large text, each is one outlined line. */}
      <View
        style={[styles.action, !main && !stacked && styles.sideAction, !main && stacked && styles.outlined]}
      >
        {showIcon && <Feather name={icon} size={main ? 18 : 17} color={tone} />}
        <Text style={[styles.label, main ? styles.labelMain : !stacked && styles.labelSide, { color: tone }]}>
          {label}
        </Text>
      </View>
    </ScaleButton>
  );
}

/** Quick entry shortcuts. Each opens Add with its entry type selected. */
export function HeroActions() {
  const { stacked, side, showMainIcon } = useActionLayout();
  return (
    <View style={[styles.row, stacked && styles.stacked]}>
      {ACTIONS.map((a) => (
        <Action
          key={a.type}
          {...a}
          stacked={stacked}
          side={side}
          showIcon={a.type === 'expense' ? showMainIcon : true}
        />
      ))}
    </View>
  );
}

export function HeroActionsSkeleton() {
  const { stacked, side, showMainIcon } = useActionLayout();
  return (
    <View
      style={[styles.row, stacked && styles.stacked]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {ACTIONS.map(({ type }) => (
        <View
          key={type}
          style={[styles.wrap, !stacked && (type === 'expense' ? styles.expenseWide : { width: side })]}
        >
          <View style={[styles.action, type !== 'expense' && !stacked && styles.sideAction]}>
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
    row: { marginHorizontal: HOME_CARD.gutter, marginTop: HOME_CARD.gap, flexDirection: 'row', gap: 8 },
    stacked: { flexDirection: 'column' },
    // One coral pill for spending; Income and Transfer stand beside it as bare marks.
    wrap: { minWidth: 0, borderRadius: theme.radius.pill },
    fillExpense: { backgroundColor: theme.colors.coral },
    expenseWide: { flex: 1 },
    sideAction: { flexDirection: 'column', gap: 2, paddingVertical: 2 },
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
    labelSide: { fontFamily: theme.font.bodyMedium, fontSize: 11 },
    labelMain: { fontFamily: theme.font.bodyBold, fontSize: 15 },
  })
);
