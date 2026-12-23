import { View, StyleSheet } from 'react-native';
import { CategoryIcon } from '@/components/CategoryIcon';
import { ScaleButton } from '@/components/ScaleButton';
import { SCREEN } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { homeInk } from '@/features/home/homeInk';
import { themedStyles } from '@/theme/themedStyles';
import type { OverviewTone } from '@/components/Overview';

/** A section's heading over its card: its name, a quiet note beside it. */
export function MeterHead({ title, note }: { title: string; note?: string }) {
  return (
    <View style={styles.head}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {!!note && <Text style={styles.headNote}>{note}</Text>}
    </View>
  );
}

/** The one card a section's rows sit on. */
export function MeterCard({ children }: { children: React.ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

/**
 * One budget or goal: its icon, its name and figure, a bar, and a line under it. `trailing` is a button of its own
 * beside the row, so it is never inside the row's press.
 */
export function MeterRow({
  icon,
  color,
  name,
  value,
  level,
  fill,
  mark,
  sub,
  subTone = 'plain',
  under,
  underTone = 'plain',
  divider,
  trailing,
  label,
  hint,
  pressID,
  onPress,
  onLongPress,
}: {
  icon: string;
  color: string;
  name: string;
  value: string;
  /** 0 to 1; no bar without it. */
  level?: number;
  fill?: string;
  /** Where today falls on the bar, 0 to 1. */
  mark?: number;
  sub: string;
  subTone?: OverviewTone;
  under?: string;
  underTone?: OverviewTone;
  divider?: boolean;
  trailing?: React.ReactNode;
  label: string;
  hint?: string;
  pressID?: string;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const ink = (tone: OverviewTone) =>
    tone === 'good'
      ? theme.colors.incomeText
      : tone === 'warn'
        ? theme.colors.warnInk
        : tone === 'bad'
          ? theme.colors.expenseText
          : homeInk.secondary;
  return (
    <View style={[styles.row, divider && styles.divider]}>
      <ScaleButton
        testID={pressID}
        onPress={onPress}
        onLongPress={onLongPress}
        style={styles.press}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
      >
        <CategoryIcon name={icon} color={color} size={17} square={36} />
        <View style={styles.main}>
          <View style={styles.line}>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            <Text style={styles.value}>{value}</Text>
          </View>
          {level != null && (
            <View style={styles.track}>
              <View
                style={[
                  styles.bar,
                  { width: `${Math.round(Math.max(0, Math.min(1, level)) * 100)}%`, backgroundColor: fill },
                ]}
              />
              {mark != null && <View style={[styles.mark, { left: `${Math.round(mark * 100)}%` }]} />}
            </View>
          )}
          <View style={styles.line}>
            <Text style={[styles.sub, { color: ink(subTone) }]} numberOfLines={2}>
              {sub}
            </Text>
            {!!under && <Text style={[styles.under, { color: ink(underTone) }]}>{under}</Text>}
          </View>
        </View>
      </ScaleButton>
      {trailing}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    head: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      columnGap: 8,
      marginHorizontal: SCREEN.gutter + 2,
      marginTop: 18,
      marginBottom: 8,
    },
    title: { fontFamily: theme.font.bodyBold, fontSize: 13, color: homeInk.text },
    headNote: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    card: {
      marginHorizontal: SCREEN.gutter,
      paddingHorizontal: 12,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: homeInk.divider },
    press: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 60,
      paddingVertical: 11,
    },
    main: { flex: 1, minWidth: 0 },
    line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    name: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 18,
      color: homeInk.text,
    },
    value: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 18,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    track: {
      height: 5,
      marginVertical: 6,
      borderRadius: 3,
      overflow: 'hidden',
      backgroundColor: theme.colors.inkHairline,
    },
    bar: { height: 5 },
    mark: { position: 'absolute', top: 0, width: 2, height: 5, backgroundColor: homeInk.text },
    sub: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, lineHeight: 17 },
    under: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      lineHeight: 17,
      fontVariant: ['tabular-nums'],
    },
  })
);
