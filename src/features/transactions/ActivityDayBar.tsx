import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { haptics } from '@/lib/haptics';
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
 * whole period instead is `ActivityShowAll`, above the list.
 */
export function ActivityDayBar({
  label,
  empty,
  filtered = false,
  spentMinor,
  hideAmounts,
  onPrev,
  onNext,
  children,
}: {
  /** "Mon 14 Dec". */
  label: string;
  empty: boolean;
  filtered?: boolean;
  /** What the day spent; null or 0 shows nothing. */
  spentMinor: number | null;
  hideAmounts: boolean;
  /** The day before / after, the same step as swiping the list; left out where there is none. */
  onPrev?: () => void;
  onNext?: () => void;
  children?: React.ReactNode;
}) {
  const showSpent = spentMinor != null && spentMinor > 0;
  const step = (label: string, icon: 'chevron-left' | 'chevron-right', on?: () => void) => (
    <Pressable
      onPress={() => {
        haptics.tap();
        on?.();
      }}
      disabled={!on}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !on }}
      style={withPressed([styles.step, !on && styles.stepOff])}
    >
      <View style={styles.stepDisc}>
        <Feather name={icon} size={17} color={homeInk.link} />
      </View>
    </Pressable>
  );
  return (
    <View style={styles.bar}>
      <View style={styles.summary}>
        <View style={styles.copy}>
          <Text
            style={styles.label}
            accessibilityRole="header"
            accessibilityLabel={
              showSpent && !hideAmounts
                ? `${label}, spent ${formatMaskableMoney(spentMinor, { masked: false })}`
                : undefined
            }
          >
            {label}
          </Text>
          {empty && (
            <Text style={styles.empty}>
              {filtered ? 'No entries match these filters' : 'Nothing logged this day'}
            </Text>
          )}
        </View>
        {showSpent && (
          <Text accessible={false} style={styles.total}>
            {`${formatMaskableMoney(spentMinor, { masked: hideAmounts })} spent`}
          </Text>
        )}
      </View>
      <View style={styles.controls}>
        {children}
        <View style={styles.steps}>
          {step('Previous day', 'chevron-left', onPrev)}
          {step('Next day', 'chevron-right', onNext)}
        </View>
      </View>
    </View>
  );
}

/** The link that switches the list from a single day to the whole period. */
export function ActivityShowAll({
  scope,
  periodTitle,
  onShowAll,
}: {
  scope: 'week' | 'month';
  periodTitle: string;
  onShowAll: () => void;
}) {
  return (
    <Pressable
      onPress={onShowAll}
      style={withPressed(styles.link)}
      accessibilityRole="button"
      accessibilityLabel={`Show all entries for ${periodTitle}`}
    >
      <Text style={styles.linkText}>Show full {scope}</Text>
      <Feather name="arrow-right" size={14} color={homeInk.link} />
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    bar: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 4,
      flexWrap: 'wrap',
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    summary: { flexGrow: 1, flexShrink: 1, flexBasis: 106, minWidth: 0, gap: 2 },
    copy: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
    controls: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      maxWidth: '100%',
    },
    steps: { flexDirection: 'row', alignItems: 'center' },
    step: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepDisc: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.surface,
    },
    stepOff: { opacity: theme.opacity.disabled },
    label: { fontFamily: theme.font.bodyBold, fontSize: 17, letterSpacing: -0.3, color: homeInk.text },
    empty: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    total: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: homeInk.secondary,
      fontVariant: ['tabular-nums'],
    },
    link: {
      minHeight: 44,
      flexDirection: 'row',
      maxWidth: '100%',
      gap: 4,
      alignItems: 'center',
      justifyContent: 'flex-start',
      paddingHorizontal: 4,
    },
    linkText: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 13.5, color: homeInk.link },
  })
);
