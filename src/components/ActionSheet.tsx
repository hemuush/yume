import { View, Pressable, Animated, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { CategoryIcon } from './CategoryIcon';
import { ModalSheet } from './ModalSheet';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { useStacked } from '@/hooks/useStacked';

import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** The icon slot and the gap after it: labels start 36 in, as in every list of the app. */
const ROW_ICON = 20;
const ROW_GAP = 16;

export interface ActionSheetItem {
  key: string;
  label: string;
  icon?: React.ComponentProps<typeof Feather>['name'];
  /** A category's own icon and colour, in place of `icon`. */
  glyph?: { name: string; color?: string };
  /** A quieter second line. */
  detail?: string;
  /** A figure at the end of the row, already formatted. */
  amount?: string;
  destructive?: boolean;
  onPress: () => void;
}

/**
 * A sheet of ruled icon rows for a menu of actions (risky ones in red); a plain yes/no confirm uses `showAlert`.
 * Built on `ModalSheet` (✕, backdrop, Android back close it); no Cancel row, no cap on action count.
 */
export function ActionSheet({
  visible,
  onClose,
  title,
  subtitle,
  items,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  items: ActionSheetItem[];
}) {
  return (
    <ModalSheet size="compact" visible={visible} onClose={onClose} title={title} subtitle={subtitle}>
      <ActionList items={items} onClose={onClose} />
    </ModalSheet>
  );
}

/** Also used inside a detail sheet, avoiding a second modal for a short menu. */
export function ActionList({ items, onClose }: { items: ActionSheetItem[]; onClose: () => void }) {
  return (
    <View>
      {items.map((item, index) => (
        <ActionSheetRow key={item.key} item={item} divider={index > 0} onClose={onClose} />
      ))}
    </View>
  );
}

function ActionSheetRow({
  item,
  divider,
  onClose,
}: {
  item: ActionSheetItem;
  /** A rule above it: every row but the first. */
  divider: boolean;
  onClose: () => void;
}) {
  const icon = !!(item.glyph || item.icon);
  // Large text or a narrow phone: the amount goes under the words, or a long one would leave the label no room.
  const stacked = useStacked();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.98);
  return (
    <AnimatedPressable
      onPress={() => {
        onClose();
        item.onPress();
      }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[styles.row, animatedStyle]}
      accessibilityRole="button"
    >
      {divider && <View style={[styles.rule, icon && styles.ruleAfterIcon]} />}
      {item.glyph ? (
        <CategoryIcon name={item.glyph.name} color={item.glyph.color} size={ROW_ICON} square={ROW_ICON} />
      ) : (
        item.icon && (
          <Feather
            name={item.icon}
            size={ROW_ICON}
            color={item.destructive ? theme.colors.expenseText : theme.colors.textPrimary}
          />
        )
      )}
      <View style={styles.words}>
        <Text style={[styles.rowLabel, item.destructive && styles.rowLabelDestructive]}>{item.label}</Text>
        {!!item.detail && <Text style={styles.detail}>{item.detail}</Text>}
        {stacked && !!item.amount && <Text style={styles.amount}>{item.amount}</Text>}
      </View>
      {item.amount
        ? !stacked && (
            <Text style={[styles.amount, styles.amountEnd]} numberOfLines={1} adjustsFontSizeToFit>
              {item.amount}
            </Text>
          )
        : !item.destructive && <Feather name="chevron-right" size={16} color={theme.colors.textMuted} />}
    </AnimatedPressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 52,
      paddingVertical: 8,
    },
    rule: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors.borderSoft,
    },
    ruleAfterIcon: { left: ROW_ICON + ROW_GAP },
    words: { flex: 1, minWidth: 0 },
    rowLabel: {
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    detail: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
    },
    amount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    amountEnd: { maxWidth: '55%', textAlign: 'right' },
    rowLabelDestructive: { color: theme.colors.expenseText },
  })
);
