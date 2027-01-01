import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { chartColor } from '@/lib/categoryTone';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { useStacked } from '@/hooks/useStacked';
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
  const stacked = useStacked();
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
      <View style={[styles.keys, stacked && styles.keysStacked]}>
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
              style={withPressed([styles.key, stacked && styles.keyStacked, on && styles.keyOn])}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${name}, ${c.percent}% of spending`}
              accessibilityHint={on ? 'Show all entries' : 'Show only these entries'}
            >
              <View style={styles.named}>
                {/* On the picked one’s sky the category’s colour would not read, so the dot is the label’s colour. */}
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: on ? theme.colors.onPicked : chartColor(category?.color ?? '') },
                  ]}
                />
                <Text
                  style={[styles.name, on && styles.nameOn]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                >
                  {name}
                </Text>
              </View>
              <Text style={[styles.percent, on && styles.nameOn]}>{c.percent}%</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginTop: 12 },
    bar: { flexDirection: 'row', gap: 3, height: 8 },
    part: { minWidth: 8, borderRadius: 4 },
    rest: { backgroundColor: theme.colors.track },
    faded: { opacity: 0.3 },
    keys: { flexDirection: 'row', gap: 6, marginTop: 8 },
    keysStacked: { flexDirection: 'column' },
    // In the page's own colour, as the tile is white; three share the row evenly, each name over its share so that it
    // stays whole, and the picked one is filled with the sky.
    key: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 0,
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.background,
    },
    // One under another: the name at the left, its share at the right.
    keyStacked: {
      flexBasis: 'auto',
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
    },
    named: { maxWidth: '100%', flexShrink: 1, flexDirection: 'row', alignItems: 'center', columnGap: 5 },
    keyOn: { backgroundColor: theme.colors.picked },
    dot: { width: 7, height: 7, borderRadius: 3.5 },
    name: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 15,
      color: theme.colors.textSecondary,
    },
    nameOn: { color: theme.colors.onPicked },
    percent: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 18,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
  })
);
