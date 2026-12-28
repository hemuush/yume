import { Pressable, View, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Text } from '@/components/Text';
import type { CategoryBreakdownItem } from '@/db/reports';
import { chartColor } from '@/lib/categoryTone';
import { sharePct } from '@/lib/format';
import { theme } from '@/constants/theme';

/** The ring's own units; `diameter` is what it is drawn at. */
const size = 132;
const radius = 54;
const length = 2 * Math.PI * radius;
export function ShareRing({
  diameter,
  rows,
  selected,
  onSelect,
}: {
  diameter: number;
  rows: CategoryBreakdownItem[];
  selected?: CategoryBreakdownItem;
  onSelect: (item: CategoryBreakdownItem) => void;
}) {
  const total = rows.reduce((sum, r) => sum + r.totalMinor, 0);
  const focus = selected ?? rows[0];
  if (!focus || total <= 0) return null;
  let start = 0;
  const segments: { row: CategoryBreakdownItem; arc: number; offset: number }[] = [];
  for (const row of rows) {
    const arc = (length * row.totalMinor) / total;
    const offset = start;
    start += arc;
    segments.push({ row, arc, offset });
  }
  return (
    <Pressable
      accessible={false}
      style={{ width: diameter, height: diameter, alignSelf: 'center' }}
      onPress={(e) => {
        const x = (e.nativeEvent.locationX * size) / diameter - size / 2,
          y = (e.nativeEvent.locationY * size) / diameter - size / 2;
        const distance = Math.hypot(x, y);
        if (distance > size / 2) return;
        const angle = (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI);
        const hit = segments.find((s) => s.offset + s.arc > angle * radius);
        onSelect(distance < radius - 12 ? focus : (hit?.row ?? focus));
      }}
    >
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width={diameter} height={diameter} viewBox="0 0 132 132">
          {segments.map(({ row, arc, offset }) => {
            const gap = segments.length === 1 ? 0 : Math.min(3, arc * 0.12);
            return (
              <Circle
                key={row.categoryId}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                transform={'rotate(' + ((offset / length) * 360 - 90) + ' 66 66)'}
                fill="none"
                stroke={chartColor(row.color)}
                strokeWidth={focus === row ? 18 : 13}
                strokeDasharray={[arc - gap, length - arc + gap]}
              />
            );
          })}
        </Svg>
        <View
          style={[
            StyleSheet.absoluteFill,
            { justifyContent: 'center', alignItems: 'center', paddingHorizontal: diameter * 0.17 },
          ]}
        >
          <Text
            numberOfLines={1}
            style={{ fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary }}
          >
            {focus.name}
          </Text>
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            style={{ fontSize: 15, fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary }}
          >
            {sharePct(focus.totalMinor / total)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}
