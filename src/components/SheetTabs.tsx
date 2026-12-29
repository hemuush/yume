import { useTabIndicator, useTabTrack } from '@/hooks/useTabIndicator';
import { Animated, View, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { tooTight } from '@/lib/tooTight';

import { themedStyles } from '@/theme/themedStyles';

/**
 * Match the main page filters, with a clear selected state and light tap feedback. When the longest word would not
 * fit a choice's share of the row (five types on a phone at large text), the tabs wrap two to a row.
 */
export function SheetTabs<T extends string>({
  options,
  value,
  onChange,
  onReselect,
  underline = false,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
  /** The picked tab tapped again, where that has something to do (Reports' Custom: other dates). */
  onReselect?: (value: T) => void;
  /** Reports' own page tabs: a line under the picked one in place of the raised pill. */
  underline?: boolean;
}) {
  const { width, fontScale } = useWindowDimensions();

  const pad = underline ? 0 : 3;
  const gap = underline ? 0 : 4;
  const { width: track, onLayout } = useTabTrack();
  const available = track ? track - 2 * pad - (options.length - 1) * gap : undefined;
  const wrap = tooTight(options, width, fontScale, available, 4);
  const indicator = useTabIndicator(
    wrap ? 0 : track,
    options.findIndex((o) => o.value === value),
    options.length,
    underline ? 0 : pad + StyleSheet.hairlineWidth,
    gap
  );
  const picked = underline ? styles.underlinePicked : styles.pillPicked;
  return (
    <View
      onLayout={onLayout}
      style={[styles.row, underline && styles.underlineRow, wrap && styles.rowWrap]}
      accessibilityRole="tablist"
    >
      {!wrap && indicator && (
        <Animated.View
          pointerEvents="none"
          style={[
            { position: 'absolute', start: pad, top: pad, bottom: pad },
            !underline && styles.pillTab,
            picked,
            indicator,
          ]}
        />
      )}
      {options.map((option) => (
        <Pressable
          key={option.value}
          onPress={() => {
            const next = option.value === value ? onReselect : onChange;
            if (!next) return;
            haptics.tap();
            next(option.value);
          }}
          accessibilityRole="tab"
          accessibilityState={{ selected: option.value === value }}
          style={withPressed([
            styles.tab,
            wrap && styles.tabWrap,
            underline ? styles.underlineTab : styles.pillTab,
            (wrap || !indicator) && option.value === value && picked,
          ])}
        >
          <Text style={[styles.label, option.value === value && styles.active]}>{option.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      marginBottom: 12,
      padding: 3,
      gap: 4,
      borderRadius: theme.radius.pill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.control,
    },
    tab: {
      flex: 1,
      minHeight: 44,
      paddingHorizontal: 2,
      paddingVertical: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // Several rows: a pill's full rounding would turn the tray into an oval, so it takes StackedSwitch's corner.
    rowWrap: { flexWrap: 'wrap', borderRadius: 24 },
    // A share of the row that fits two to a line (a zero basis would let all of them squeeze onto one).
    tabWrap: { flex: undefined, flexGrow: 1, flexBasis: '45%' },
    // The picked tab is a white piece raised from the track.
    pillPicked: { backgroundColor: theme.colors.pill, ...theme.shadow.tray },
    pillTab: { borderRadius: theme.radius.pill },
    underlineRow: {
      padding: 0,
      gap: 0,
      borderRadius: 0,
      borderWidth: 0,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.borderSoft,
      backgroundColor: 'transparent',
    },
    underlineTab: { minHeight: 48, borderBottomWidth: 2, borderBottomColor: 'transparent' },
    underlinePicked: {
      borderBottomWidth: 2,
      borderBottomColor: theme.colors.ink,
      backgroundColor: theme.colors.surface,
      borderTopLeftRadius: 12,
      borderTopRightRadius: 12,
    },
    label: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.home.secondaryText,
      textAlign: 'center',
    },
    active: { fontFamily: theme.font.bodyMedium, color: theme.colors.textPrimary },
  })
);
