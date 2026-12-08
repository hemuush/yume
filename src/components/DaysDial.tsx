import { View, StyleSheet } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { homeInk } from '@/features/home/homeInk';
import { themedStyles } from '@/theme/themedStyles';

const VIEW = 104;
const CENTER = VIEW / 2;

/**
 * A small ring of day ticks, as on Home's month card: the days gone are dark, today is coral and the days to come are
 * pale. The days left sit in the middle, and screen readers receive the remaining time as one label.
 */
export function DaysDial({
  total,
  done,
  daysLeft,
  size = 72,
}: {
  total: number;
  done: number;
  daysLeft: number;
  size?: number;
}) {
  const ink = homeInk;
  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityLabel={daysLeft === 0 ? 'Last day' : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${VIEW} ${VIEW}`}>
        {Array.from({ length: total }, (_, i) => {
          const angle = -Math.PI / 2 + (i / total) * 2 * Math.PI;
          const past = i < done;
          const length = past ? 9 : 6;
          const outer = CENTER - 3;
          return (
            <Line
              key={i}
              x1={CENTER + Math.cos(angle) * (outer - length)}
              y1={CENTER + Math.sin(angle) * (outer - length)}
              x2={CENTER + Math.cos(angle) * outer}
              y2={CENTER + Math.sin(angle) * outer}
              stroke={i === done - 1 ? ink.today : past ? ink.tick : ink.rest}
              strokeWidth={i === done - 1 ? 2.6 : 2}
              strokeLinecap="round"
            />
          );
        })}
      </Svg>
      <View style={styles.centre} pointerEvents="none">
        <Text style={styles.days}>{daysLeft}</Text>
        <Text style={styles.caption}>{daysLeft === 1 ? 'day left' : 'days left'}</Text>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    centre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    days: { fontFamily: theme.font.bodyBold, fontSize: 14, lineHeight: 17, color: theme.colors.textPrimary },
    caption: { fontFamily: theme.font.body, fontSize: 10, lineHeight: 12, color: theme.colors.textSecondary },
  })
);
