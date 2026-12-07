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
import { useStacked } from '@/hooks/useStacked';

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
  onPrev,
  onNext,
}: {
  /** "Mon 14 Dec". */
  label: string;
  empty: boolean;
  /** What the day spent; null or 0 shows nothing. */
  spentMinor: number | null;
  hideAmounts: boolean;
  /** The day before / after, the same step as swiping the list; left out where there is none. */
  onPrev?: () => void;
  onNext?: () => void;
}) {
  const stacked = useStacked();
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
      {step('Previous day', 'chevron-left', onPrev)}
      <View style={[styles.summary, stacked && styles.summaryStacked]}>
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
          {empty && <Text style={styles.empty}>Nothing logged this day</Text>}
        </View>
        {showSpent && (
          <Text accessible={false} style={[styles.total, stacked && styles.totalStacked]}>
            {formatMaskableMoney(spentMinor, { masked: hideAmounts })}
          </Text>
        )}
      </View>
      {step('Next day', 'chevron-right', onNext)}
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
      gap: 6,
    },
    summary: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
    summaryStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 2 },
    copy: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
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
      backgroundColor: homeInk.chip,
    },
    stepOff: { opacity: theme.opacity.disabled },
    label: { fontFamily: theme.font.bodyBold, fontSize: 17, letterSpacing: -0.3, color: homeInk.text },
    empty: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    total: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    totalStacked: { color: homeInk.secondary },
    link: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginHorizontal: SCREEN.gutter },
    linkText: { fontFamily: theme.font.bodyMedium, fontSize: 13.5, color: homeInk.link },
  })
);
