import type { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/features/home/homeInk';

/** A ring that fills clockwise from the top, with its label in the middle. Decorative: the row says the same in words. */
export function GoalRing({
  percent,
  color,
  size = 64,
  label,
  children,
}: {
  percent: number;
  color: string;
  size?: number;
  label?: string;
  /** What the ring goes round instead of a label: the goal's icon. */
  children?: ReactNode;
}) {
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const filled = (Math.max(0, Math.min(100, percent)) / 100) * circumference;
  return (
    <View
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={homeInk.rest} strokeWidth={stroke} fill="none" />
        {filled > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${filled} ${circumference}`}
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
          />
        )}
      </Svg>
      {(!!label || !!children) && (
        <View style={styles.centre} pointerEvents="none">
          {children ?? <Text style={styles.label}>{label}</Text>}
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    centre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    label: { fontFamily: theme.font.bodyBold, fontSize: 11, color: theme.colors.textPrimary },
  })
);
