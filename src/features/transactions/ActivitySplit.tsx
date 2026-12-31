import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { chartColor } from '@/lib/categoryTone';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { homeInk } from '@/theme/ink';
import { themedStyles } from '@/theme/themedStyles';
import type { Category } from '@/types';
import type { SpendSplit } from './spendSplit';

/**
 * Under the week or the calendar: one thin bar of where the period's money went, and its biggest categories named
 * with their shares. Tapping one lists only its entries; tapping it again lists everything.
 */
export function ActivitySplit({
  split,
  categoriesById,
  picked,
  onPick,
}: {
  split: SpendSplit;
  categoriesById: ReadonlyMap<string, Category>;
  /** The one category the list is narrowed to, if it is. */
  picked: string | null;
  onPick: (categoryId: string) => void;
}) {
  const narrowed = split.top.some((c) => c.id === picked);
  return (
    <View style={styles.wrap}>
      <View style={styles.bar}>
        {split.top.map((c) => (
          <View
            key={c.id}
            style={[
              styles.part,
              { flex: c.minor, backgroundColor: chartColor(categoriesById.get(c.id)?.color ?? '') },
              narrowed && c.id !== picked && styles.faded,
            ]}
          />
        ))}
        {split.restMinor > 0 && <View style={[styles.part, styles.rest, { flex: split.restMinor }]} />}
      </View>
      <View style={styles.keys}>
        {split.top.map((c) => {
          const category = categoriesById.get(c.id);
          const name = category?.name ?? '';
          const on = c.id === picked;
          return (
            <Pressable
              key={c.id}
              onPress={() => {
                haptics.tap();
                onPick(c.id);
              }}
              hitSlop={4}
              style={withPressed(styles.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${name}, ${c.percent}% of spending`}
              accessibilityHint={on ? 'Show all entries' : 'Show only these entries'}
            >
              <View style={[styles.dot, { backgroundColor: chartColor(category?.color ?? '') }]} />
              <Text style={[styles.name, on && styles.nameOn]} numberOfLines={1}>
                {name}
              </Text>
              <Text style={styles.percent}>{c.percent}%</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: {
      marginTop: 6,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: homeInk.divider,
    },
    bar: { flexDirection: 'row', gap: 2, height: 6, borderRadius: 3, overflow: 'hidden' },
    part: { minWidth: 4 },
    rest: { backgroundColor: theme.colors.home.control },
    faded: { opacity: 0.3 },
    keys: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 10 },
    key: { flexShrink: 1, minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 5 },
    dot: { width: 7, height: 7, borderRadius: 4 },
    name: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 12, color: homeInk.secondary },
    nameOn: { fontFamily: theme.font.bodyBold, color: homeInk.text },
    percent: {
      fontFamily: theme.font.bodyBold,
      fontSize: 12,
      fontVariant: ['tabular-nums'],
      color: homeInk.text,
    },
  })
);
