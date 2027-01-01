import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { chartColor } from '@/lib/categoryTone';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { useStacked } from '@/hooks/useStacked';
import { formatMoneyDisplay } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import type { Category } from '@/types';
import type { SpendSplit } from './spendSplit';

/**
 * Under the week or the calendar: the ring's key, two to a row, with what each biggest category came to and its share. Tapping one lists only its entries; tapping it again lists everything.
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
  const restPercent = Math.max(0, 100 - split.top.reduce((sum, c) => sum + c.percent, 0));
  return (
    <View style={styles.wrap}>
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
            style={withPressed([styles.cell, stacked && styles.cellStacked, on && styles.cellOn])}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${name}, ${formatMoneyDisplay(c.minor)}, ${c.percent}% of spending`}
            accessibilityHint={on ? 'Show all entries' : 'Show only these entries'}
          >
            <View style={[styles.stripe, { backgroundColor: chartColor(category?.color ?? '') }]} />
            <View style={styles.mid}>
              <Text style={styles.name} numberOfLines={1}>
                {name}
              </Text>
              <Text style={styles.percent}>{c.percent}%</Text>
            </View>
            <Text style={styles.amount}>{formatMoneyDisplay(c.minor)}</Text>
          </Pressable>
        );
      })}
      {split.restMinor > 0 && (
        <View style={[styles.cell, stacked && styles.cellStacked]} accessible>
          <View style={[styles.stripe, styles.rest]} />
          <View style={styles.mid}>
            <Text style={styles.name} numberOfLines={1}>
              Everything else
            </Text>
            <Text style={styles.percent}>{restPercent}%</Text>
          </View>
          <Text style={styles.amount}>{formatMoneyDisplay(split.restMinor)}</Text>
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginTop: 6, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
    rest: { backgroundColor: theme.colors.borderSoft },
    cellStacked: { width: '100%' },
    cell: {
      width: '48%',
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.divider,
    },
    cellOn: { borderBottomColor: theme.colors.ink },
    stripe: { width: 4, height: 30, borderRadius: 2 },
    mid: { flex: 1, minWidth: 0 },
    name: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    percent: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
  })
);
