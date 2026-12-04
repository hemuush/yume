import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { withPressed } from '@/lib/pressed';
import { homeInk } from '@/features/home/homeInk';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Under the calendar: which day the list below shows, and a way to see the whole period's entries instead. A day with
 * nothing on it says so here, so the list is never just blank.
 */
export function ActivityDayBar({
  label,
  empty,
  periodTitle,
  onShowAll,
}: {
  /** "Mon 14 Dec". */
  label: string;
  empty: boolean;
  /** "December" or "Dec 8 – 14": what the link says it opens. */
  periodTitle: string;
  onShowAll: () => void;
}) {
  return (
    <View style={styles.bar}>
      <View style={styles.copy}>
        <Text style={styles.label} accessibilityRole="header">
          {label}
        </Text>
        {empty && <Text style={styles.empty}>Nothing logged this day</Text>}
      </View>
      <Pressable
        onPress={onShowAll}
        style={withPressed(styles.link)}
        accessibilityRole="button"
        accessibilityLabel={`Show all of ${periodTitle}`}
      >
        <Text style={styles.linkText} numberOfLines={1}>
          All of {periodTitle}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    bar: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 12,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    copy: { flexShrink: 1, minWidth: 0 },
    label: { fontFamily: theme.font.bodyBold, fontSize: 17, letterSpacing: -0.3, color: homeInk.text },
    empty: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.faint },
    link: { minHeight: 44, justifyContent: 'center', maxWidth: '50%' },
    linkText: { fontFamily: theme.font.bodyMedium, fontSize: 13.5, color: homeInk.link },
  })
);
