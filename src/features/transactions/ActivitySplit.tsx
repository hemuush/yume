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
              {/* On the picked chip’s ink the category’s colour would not read, so the dot is the label’s colour. */}
              <View
                style={[
                  styles.dot,
                  { backgroundColor: on ? theme.colors.background : chartColor(category?.color ?? '') },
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
    wrap: { marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.colors.divider },
    bar: { flexDirection: 'row', gap: 3, height: 4 },
    part: { minWidth: 4, borderRadius: 2 },
    rest: { backgroundColor: theme.colors.borderSoft },
    faded: { opacity: 0.3 },
    keys: { flexDirection: 'row', gap: 6, marginTop: 8 },
    keysStacked: { flexDirection: 'column' },
    // An outlined chip like the app's others, sharing the row out evenly; the picked one is filled with ink.
    key: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 0,
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      // Tight, so “Groceries” stays whole in a third of a 360 dp phone.
      gap: 4,
      paddingHorizontal: 6,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    keyStacked: { flexBasis: 'auto' },
    keyOn: { backgroundColor: theme.colors.ink, borderColor: theme.colors.ink },
    dot: { width: 6, height: 6, borderRadius: 3 },
    name: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 11, color: theme.colors.textPrimary },
    nameOn: { color: theme.colors.background },
    percent: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
  })
);
