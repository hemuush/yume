import { View, type StyleProp, type ViewStyle } from 'react-native';
import { theme } from '@/constants/theme';

interface Props {
  width: number;
  height: number;
  radius?: number;
  circle?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Reserves space for the loaded content without starting an animation for every shape. */
export function Skeleton({ width, height, radius = 6, circle = false, style }: Props) {
  const r = circle ? height / 2 : radius;

  return (
    <View
      style={[
        { width, height, borderRadius: r, backgroundColor: theme.colors.surfaceAlt, overflow: 'hidden' },
        style,
      ]}
    />
  );
}
