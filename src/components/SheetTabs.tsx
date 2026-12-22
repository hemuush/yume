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
  ledgerStyle = false,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
  ledgerStyle?: boolean;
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
    pad + (ledgerStyle ? StyleSheet.hairlineWidth : 0),
    4
  );
  const picked = ledgerStyle ? styles.ledgerPicked : styles.pillPicked;
  return (
    <View
      onLayout={onLayout}
      style={[styles.row, ledgerStyle && styles.ledgerRow, wrap && styles.rowWrap]}
      accessibilityRole="tablist"
    >
      {!wrap && indicator && (
        <Animated.View
          pointerEvents="none"
          style={[
            { position: 'absolute', start: pad, top: pad, bottom: pad },
            styles.pillTab,
            picked,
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
            ledgerStyle && styles.ledgerTab,
            (wrap || !indicator) && option.value === value && picked,
          ])}
        >
          <Text
            style={[styles.label, ledgerStyle && styles.ledgerLabel, option.value === value && styles.active]}
          >
            {option.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      borderBottomWidth: 0,
      marginBottom: 12,
      padding: 3,
      gap: 4,
      borderRadius: 24,
      backgroundColor: theme.colors.surfaceAlt,
    },
    tab: {
      flex: 1,
      minHeight: 48,
      paddingHorizontal: 2,
      paddingVertical: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowWrap: { flexWrap: 'wrap' },
    // A share of the row that fits two to a line (a zero basis would let all of them squeeze onto one).
    tabWrap: { flex: undefined, flexGrow: 1, flexBasis: '45%' },
    // The picked tab is a white piece raised from the warm track.
    pillPicked: { backgroundColor: theme.colors.pill, boxShadow: '0px 1px 2px rgba(60,50,20,0.12)' },
    pillTab: { borderRadius: 21 },
    label: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
    active: { fontFamily: theme.font.bodyMedium, color: theme.colors.textPrimary },
    ledgerRow: {
      backgroundColor: theme.colors.home.control,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      borderRadius: theme.radius.pill,
      marginBottom: 12,
    },
    ledgerTab: { minHeight: 44, paddingVertical: 6, borderRadius: theme.radius.pill },
    ledgerPicked: { backgroundColor: theme.colors.pill, ...theme.shadow.tray },
    ledgerLabel: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.home.secondaryText },
  })
);
