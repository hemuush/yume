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
 * with their shares on one line, as You names where the money sits, the `trailing` link (Insights) at its end. Tapping one lists only its
 * entries; tapping it again lists everything. At large text or on a narrow phone the pills go one under another.
 */
export function ActivitySplit({
  split,
  categoriesById,
  picked,
  onPick,
  trailing,
}: {
  split: SpendSplit;
  categoriesById: ReadonlyMap<string, Category>;
  /** The one category the list is narrowed to, if it is. */
  picked: string | null;
  onPick: (categoryId: string) => void;
  /** What ends the row of names: Activity's Insights link. */
  trailing?: React.ReactNode;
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
              style={withPressed([
                styles.key,
                stacked && styles.keyStacked,
                on && [styles.keyOn, styles.keyOnPadded],
              ])}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${name}, ${c.percent}% of spending`}
              accessibilityHint={on ? 'Show all entries' : 'Show only these entries'}
            >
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
              <Text style={[styles.percent, on && styles.nameOn]}>{c.percent}%</Text>
            </Pressable>
          );
        })}
        {trailing != null && (
          <View style={[styles.trailing, stacked && styles.trailingStacked]}>{trailing}</View>
        )}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginTop: 12 },
    // As thick as You's bar of where the money sits.
    bar: { flexDirection: 'row', gap: 3, height: 10 },
    part: { minWidth: 10, borderRadius: 5 },
    rest: { backgroundColor: theme.colors.track },
    faded: { opacity: 0.3 },
    // One line: the names, then the trailing link pushed to the row's end. They wrap if they must.
    keys: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: 18,
      rowGap: 0,
      marginTop: 4,
    },
    keysStacked: { flexDirection: 'column', alignItems: 'stretch', flexWrap: 'nowrap' },
    // A plain name on the page, as You's list is; only the picked one is filled with the sky.
    key: {
      flexShrink: 1,
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: 7,
      borderRadius: theme.radius.pill,
    },
    keyOnPadded: { paddingHorizontal: 12, marginHorizontal: -12 },
    // One under another: the name at the left, its share at the right.
    keyStacked: { minHeight: 44 },
    keyOn: { backgroundColor: theme.colors.picked },
    dot: { width: 8, height: 8, borderRadius: 4 },
    name: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    nameOn: { color: theme.colors.onPicked },
    percent: {
      marginLeft: 'auto',
      fontFamily: theme.font.bodyBold,
      fontSize: 12,
      lineHeight: 16,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    trailing: { marginLeft: 'auto' },
    trailingStacked: { alignSelf: 'flex-end' },
  })
);
