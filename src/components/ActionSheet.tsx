import { View, Pressable, Animated, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from './MaterialCommunityIcons';
import { CategoryIcon } from './CategoryIcon';
import { ModalSheet } from './ModalSheet';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { withPressed } from '@/lib/pressed';
import { useStacked } from '@/hooks/useStacked';

import { themedStyles } from '@/theme/themedStyles';
import { badgeInk, IconBadge } from './IconBadge';
import { ROW_GAP, ROW_GLYPH, ROW_TEXT } from './rowMetrics';
import { tile } from './screenStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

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
  /** The one of a list of choices that is on: a tick follows its name. */
  picked?: boolean;
  /** What is read out for the row, where its parts alone do not say enough. */
  spoken?: string;
  destructive?: boolean;
  /** A pin at the end of the row, pressed on its own: it leaves the sheet open. */
  pin?: { pinned: boolean; label: string; onPress: () => void };
  onPress: () => void;
}

/**
 * A sheet of icon rows on one tile, ruled apart, for a menu of actions (risky ones in red); a plain yes/no confirm uses `showAlert`.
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
    <View style={styles.list}>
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
  const pin = item.pin;
  const row = (
    <AnimatedPressable
      onPress={() => {
        onClose();
        item.onPress();
      }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[styles.row, pin && styles.rowBesidePin, animatedStyle]}
      accessibilityRole="button"
      accessibilityLabel={item.spoken}
      accessibilityState={item.picked != null ? { selected: item.picked } : undefined}
    >
      {divider && !pin && <View style={[styles.rule, icon && styles.ruleAfterIcon]} />}
      {item.glyph ? (
        <CategoryIcon name={item.glyph.name} color={item.glyph.color} />
      ) : (
        item.icon && (
          <IconBadge tone={item.destructive ? 'bad' : 'plain'}>
            <Feather name={item.icon} size={ROW_GLYPH} color={badgeInk(item.destructive ? 'bad' : 'plain')} />
          </IconBadge>
        )
      )}
      <View style={styles.words}>
        <View style={styles.name}>
          <Text style={[styles.rowLabel, item.destructive && styles.rowLabelDestructive]}>{item.label}</Text>
          {item.picked && <Feather name="check" size={16} color={theme.colors.link} />}
        </View>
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
  if (!pin) return row;
  return (
    <View style={styles.pinned}>
      {divider && <View style={[styles.rule, icon && styles.ruleAfterIcon]} />}
      {row}
      <Pressable
        onPress={pin.onPress}
        style={withPressed(styles.pin)}
        accessibilityRole="button"
        accessibilityLabel={pin.label}
        accessibilityState={{ selected: pin.pinned }}
      >
        <MaterialCommunityIcons
          name={pin.pinned ? 'pin' : 'pin-outline'}
          size={20}
          color={pin.pinned ? theme.colors.link : theme.colors.textMuted}
        />
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    list: tile(),
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 52,
      paddingVertical: 9,
    },
    pinned: { flexDirection: 'row', alignItems: 'center' },
    rowBesidePin: { flex: 1, minWidth: 0 },
    // Its icon ends where the other rows' figures do.
    pin: { width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
    rule: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 1,
      backgroundColor: theme.colors.borderSoft,
    },
    ruleAfterIcon: { left: ROW_TEXT },
    words: { flex: 1, minWidth: 0 },
    name: { flexDirection: 'row', alignItems: 'center', columnGap: 6 },
    rowLabel: {
      flexShrink: 1,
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
