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

/** The white dock's own padding round the three. */
const DOCK = 4;
/** What the three take side by side: their words at normal text size, and the icons and space round them. */
const WORDS = 184;
const AROUND = 111;
/** The plus and the gap after it. */
const PLUS = 23;

function useActionLayout() {
  const narrow = useStacked();
  const { width, fontScale } = useWindowDimensions();
  const room = width - 2 * (SCREEN.gutter + DOCK);
  const needed = AROUND + WORDS * Math.max(1, fontScale);
  // Every label keeps its one line: short of room the plus goes first, then the three stand one under another.
  const stacked = narrow || needed - PLUS > room;
  return { stacked, showMainIcon: stacked || needed <= room };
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
        main ? styles.fillExpense : styles.fillSide,
        !stacked && (main ? styles.expenseWide : styles.sideWide),
      ]}
      accessibilityRole="button"
      accessibilityLabel={main ? 'Add expense' : `Add ${label.toLowerCase()}`}
    >
      <View style={styles.action}>
        {showIcon && (
          <Feather
            name={icon}
            size={main ? 18 : 17}
            color={main ? tone : type === 'income' ? theme.colors.incomeText : theme.colors.link}
          />
        )}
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
          style={[
            styles.wrap,
            styles.fillSide,
            !stacked && (type === 'expense' ? styles.expenseWide : styles.sideWide),
          ]}
        >
          <View style={styles.action}>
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
    // One white dock that the three rest in: a coral pill for spending, Income and Transfer beside it on pale sky.
    row: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 12,
      padding: DOCK,
      flexDirection: 'row',
      gap: 4,
      borderRadius: 32,
      backgroundColor: theme.colors.surface,
    },
    stacked: { flexDirection: 'column' },
    // Income and Transfer are as tall as the main one.
    wrap: { minWidth: 0, borderRadius: theme.radius.pill },
    fillExpense: { backgroundColor: theme.colors.coral },
    fillSide: { backgroundColor: theme.colors.primaryTint },
    // Each is as wide as its words, so all have the same space round them; most of what is left goes to the main one.
    expenseWide: { flexGrow: 2, flexShrink: 1 },
    sideWide: { flexGrow: 1, flexShrink: 1 },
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
      minHeight: 50,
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
