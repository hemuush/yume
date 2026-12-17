import { useTabIndicator, useTabTrack } from '@/hooks/useTabIndicator';
import { Animated, View, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { tooTight } from '@/lib/tooTight';

import { useAccent } from '@/theme/AccentContext';
import { interactionColors } from '@/theme/interactionColors';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Match the main page filters, with a clear selected state and light tap feedback. When the longest word would not
 * fit a choice's share of the row (five types on a phone at large text), the tabs wrap two to a row.
 */
export function SheetTabs<T extends string>({
  options,
  value,
  onChange,
  variant = 'pill',
  ledgerStyle = false,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
  variant?: 'underline' | 'pill';
  ledgerStyle?: boolean;
}) {
  const { accent } = useAccent();
  const colors = interactionColors(accent);
  const { width, fontScale } = useWindowDimensions();

  const pill = variant === 'pill';
  const pad = pill ? 3 : 0;
  const { width: track, onLayout } = useTabTrack();
  const available = track ? track - 2 * pad - (pill ? (options.length - 1) * 4 : 0) : undefined;
  const wrap = tooTight(options, width, fontScale, available, 4);
  const indicator = useTabIndicator(
    wrap ? 0 : track,
    options.findIndex((o) => o.value === value),
    options.length,
    pad + (ledgerStyle ? StyleSheet.hairlineWidth : 0),
    pill ? 4 : 0
  );
  const picked = pill
    ? ledgerStyle
      ? styles.ledgerPicked
      : styles.pillPicked
    : [styles.selected, { borderBottomColor: colors.ink }];
  return (
    <View
      onLayout={onLayout}
      style={[
        styles.row,
        variant === 'pill' && styles.pillRow,
        ledgerStyle && styles.ledgerRow,
        wrap && styles.rowWrap,
      ]}
      accessibilityRole="tablist"
    >
      {!wrap && indicator && (
        <Animated.View
          pointerEvents="none"
          style={[
            { position: 'absolute', start: pad, top: pad, bottom: pad },
            pill ? styles.pillTab : { borderBottomWidth: 2 },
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
            variant === 'pill' && styles.pillTab,
            ledgerStyle && styles.ledgerTab,
            (wrap || !indicator) && option.value === value && picked,
          ])}
        >
          <Text
            style={[
              styles.label,
              ledgerStyle && styles.ledgerLabel,
              option.value === value && styles.active,
              variant === 'pill' && option.value === value && styles.pillActive,
            ]}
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
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.borderSoft,
      marginBottom: 12,
    },
    tab: {
      flex: 1,
      minHeight: 48,
      paddingHorizontal: 2,
      paddingVertical: 10,
      alignItems: 'center',
      justifyContent: 'center',
      borderBottomWidth: 2,
      borderBottomColor: 'transparent',
    },
    selected: {
      borderBottomColor: theme.colors.ink,
      backgroundColor: theme.colors.surface,
      borderTopLeftRadius: 12,
      borderTopRightRadius: 12,
    },
    rowWrap: { flexWrap: 'wrap' },
    // A share of the row that fits two to a line (a zero basis would let all of them squeeze onto one).
    tabWrap: { flex: undefined, flexGrow: 1, flexBasis: '45%' },
    pillRow: {
      borderBottomWidth: 0,
      padding: 3,
      gap: 4,
      borderRadius: 24,
      backgroundColor: theme.colors.surfaceAlt,
    },
    // The picked tab is a white piece raised from the warm track.
    pillPicked: { backgroundColor: theme.colors.surface, boxShadow: '0px 1px 2px rgba(60,50,20,0.12)' },
    pillTab: { borderBottomWidth: 0, borderRadius: 21 },
    pillActive: { color: theme.colors.textPrimary },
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
    ledgerPicked: { backgroundColor: theme.colors.home.surface, ...theme.shadow.tray },
    ledgerLabel: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.home.secondaryText },
  })
);
