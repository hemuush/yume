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
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { width, fontScale } = useWindowDimensions();

  const pad = 3;
  const { width: track, onLayout } = useTabTrack();
  const available = track ? track - 2 * pad - (options.length - 1) * 4 : undefined;
  const wrap = tooTight(options, width, fontScale, available, 4);
  const indicator = useTabIndicator(
    wrap ? 0 : track,
    options.findIndex((o) => o.value === value),
    options.length,
    pad + StyleSheet.hairlineWidth,
    4
  );
  return (
    <View onLayout={onLayout} style={[styles.row, wrap && styles.rowWrap]} accessibilityRole="tablist">
      {!wrap && indicator && (
        <Animated.View
          pointerEvents="none"
          style={[
            { position: 'absolute', start: pad, top: pad, bottom: pad },
            styles.pillTab,
            styles.pillPicked,
            indicator,
          ]}
        />
      )}
      {options.map((option) => (
        <Pressable
          key={option.value}
          onPress={() => {
            if (option.value === value) return;
            haptics.tap();
            onChange(option.value);
          }}
          accessibilityRole="tab"
          accessibilityState={{ selected: option.value === value }}
          style={withPressed([
            styles.tab,
            wrap && styles.tabWrap,
            styles.pillTab,
            (wrap || !indicator) && option.value === value && styles.pillPicked,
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
    rowWrap: { flexWrap: 'wrap' },
    // A share of the row that fits two to a line (a zero basis would let all of them squeeze onto one).
    tabWrap: { flex: undefined, flexGrow: 1, flexBasis: '45%' },
    // The picked tab is a white piece raised from the track.
    pillPicked: { backgroundColor: theme.colors.pill, ...theme.shadow.tray },
    pillTab: { borderRadius: theme.radius.pill },
    label: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.home.secondaryText,
      textAlign: 'center',
    },
    active: { fontFamily: theme.font.bodyMedium, color: theme.colors.textPrimary },
  })
);
