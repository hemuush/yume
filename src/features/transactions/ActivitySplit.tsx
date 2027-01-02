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
 * with their shares on one line of small pills, the `trailing` link (Insights) at its end. Tapping one lists only its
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
              style={withPressed([styles.key, stacked && styles.keyStacked, on && styles.keyOn])}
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
                style={[styles.name, !stacked && styles.nameInline, on && styles.nameOn]}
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
    bar: { flexDirection: 'row', gap: 3, height: 8 },
    part: { minWidth: 8, borderRadius: 4 },
    rest: { backgroundColor: theme.colors.track },
    faded: { opacity: 0.3 },
    // One line: the names as small pills, then the trailing link pushed to the row's end. They wrap if they must.
    keys: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 8 },
    keysStacked: { flexDirection: 'column', alignItems: 'stretch', flexWrap: 'nowrap' },
    // In the page's own colour, as the tile is white; the picked one is filled with the sky.
    key: {
      flexShrink: 1,
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: 6,
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.background,
    },
    // One under another: the name at the left, its share at the right.
    keyStacked: { minHeight: 44, paddingHorizontal: 14, borderRadius: theme.radius.lg },
    keyOn: { backgroundColor: theme.colors.picked },
    dot: { width: 7, height: 7, borderRadius: 3.5 },
    name: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    nameInline: { flexGrow: 0 },
    nameOn: { color: theme.colors.onPicked },
    percent: {
      marginLeft: 'auto',
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      lineHeight: 16,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    trailing: { marginLeft: 'auto' },
    trailingStacked: { alignSelf: 'flex-end' },
  })
);
