import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { withPressed } from '@/lib/pressed';
import { formatMaskableMoney } from '@/lib/money';
import { homeInk } from '@/features/home/homeInk';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Under the calendar: which day the list below shows, with what it spent at the right (the card under it no longer
 * repeats the day's name). A day with nothing on it says so here, so the list is never just blank. The way to see the
 * whole period instead is `ActivityShowAll`, under the list.
 */
export function ActivityDayBar({
  label,
  empty,
  spentMinor,
  hideAmounts,
}: {
  /** "Mon 14 Dec". */
  label: string;
  empty: boolean;
  /** What the day spent; null or 0 shows nothing. */
  spentMinor: number | null;
  hideAmounts: boolean;
}) {
  return (
    <View style={styles.bar}>
      <View style={styles.copy}>
        <Text
          style={styles.label}
          accessibilityRole="header"
          accessibilityLabel={
            spentMinor != null && spentMinor > 0 && !hideAmounts
              ? `${label}, spent ${formatMaskableMoney(spentMinor, { masked: false })}`
              : undefined
          }
        >
          {label}
        </Text>
        {empty && <Text style={styles.empty}>Nothing logged this day</Text>}
      </View>
      {spentMinor != null && spentMinor > 0 && (
        <Text style={styles.total}>{formatMaskableMoney(spentMinor, { masked: hideAmounts })}</Text>
      )}
    </View>
  );
}

/** Under a single day's list: the link that shows the whole period's entries instead. */
export function ActivityShowAll({ periodTitle, onShowAll }: { periodTitle: string; onShowAll: () => void }) {
  return (
    <Pressable
      onPress={onShowAll}
      style={withPressed(styles.link)}
      accessibilityRole="button"
      accessibilityLabel={`Show all of ${periodTitle}`}
    >
      <Text style={styles.linkText} numberOfLines={1}>
        See all of {periodTitle}
      </Text>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    bar: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 4,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    copy: { flexShrink: 1, minWidth: 0 },
    label: { fontFamily: theme.font.bodyBold, fontSize: 17, letterSpacing: -0.3, color: homeInk.text },
    empty: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    total: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    link: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginHorizontal: SCREEN.gutter },
    linkText: { fontFamily: theme.font.bodyMedium, fontSize: 13.5, color: homeInk.link },
  })
);
