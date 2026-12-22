import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { CategoryIcon } from '@/components/CategoryIcon';
import { parseLocalIsoDate } from '@/lib/date';
import { inParent, joinSub, parentNameOf } from '@/lib/categoryLabel';
import { theme } from '@/constants/theme';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { softTint } from '@/components/softTint';
import { useAccent } from '@/theme/AccentContext';
import type { LargestExpense } from '@/db/reports';
import type { Category } from '@/types';
import { styles } from './reports.styles';
import { themedStyles } from '@/theme/themedStyles';

/** Fewer entries than this and a "top 5" is just the list. */
const BIGGEST_MIN_ENTRIES = 3;

/**
 * The period's largest single everyday expenses (bills left out), in the day card's row; tapping one opens its day
 * on the heatmap.
 */
export function BiggestSpends({
  items,
  catById,
  openIso,
  onOpenDay,
}: {
  items: LargestExpense[];
  catById: Map<string, Category>;
  /** The heatmap day currently open, marked in the list. */
  openIso: string | null;
  onOpenDay: (iso: string) => void;
}) {
  const { accent } = useAccent();
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, 3);
  if (items.length < BIGGEST_MIN_ENTRIES) return null;
  return (
    <View style={styles.bigBlock}>
      <View style={styles.storyHead}>
        <Text style={styles.blockTitle}>Biggest everyday spends</Text>
        {items.length > 3 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={expanded ? 'Show fewer biggest purchases' : 'View all biggest purchases'}
            onPress={() => setExpanded((v) => !v)}
            style={withPressed({ minHeight: 44, justifyContent: 'center', alignItems: 'flex-end' })}
          >
            <Text style={{ fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.link }}>
              {expanded ? 'Show fewer' : `View all ${items.length}`}
            </Text>
          </Pressable>
        ) : (
          <Text style={styles.storyPos}>Top {shown.length}</Text>
        )}
      </View>
      <View style={styles.bigCard}>
        {shown.map((e, i) => {
          const cat = e.categoryId ? catById.get(e.categoryId) : undefined;
          const catName = cat?.name ?? 'Expense';
          const note = e.note && e.note !== catName ? e.note : null;
          const day = parseLocalIsoDate(e.date).toLocaleDateString(undefined, {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
          });
          const sub = joinSub([day, note ? catName : inParent(parentNameOf(e.categoryId, catById))]);
          return (
            <Pressable
              key={e.id}
              onPress={() => onOpenDay(e.date)}
              style={withPressedTint(accent, [
                styles.dayRow,
                compact.row,
                i === 0 && { borderTopWidth: 0 },
                openIso === e.date && { backgroundColor: softTint(accent, 0.16) },
              ])}
              accessibilityRole="button"
              accessibilityLabel={`${note ?? catName}, ${day}. Show this day`}
            >
              <CategoryIcon
                name={cat?.icon ?? 'swap-horizontal'}
                color={cat?.color}
                size={15}
                square={32}
                round
              />
              <View style={styles.dayMid}>
                <Text style={styles.dayName} numberOfLines={2}>
                  {note ?? catName}
                </Text>
                <Text style={[styles.daySub, compact.sub]} numberOfLines={1}>
                  {sub}
                </Text>
              </View>
              <Text style={styles.dayAmt}>
                −<Amount minor={e.amountMinor} sensitive={cat?.isSensitive} />
              </Text>
            </Pressable>
          );
        })}
        <Text style={compact.note}>Rent, EMI and other bills are not listed here</Text>
      </View>
    </View>
  );
}

// This list only: the day sheet's rows keep the shared, roomier size.
const compact = themedStyles(() =>
  StyleSheet.create({
    row: { minHeight: 48, gap: 8, paddingVertical: 6, paddingHorizontal: 12 },
    sub: { fontFamily: theme.font.body, fontSize: 12, marginTop: 1 },
    note: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.divider,
      paddingHorizontal: 12,
      paddingVertical: 10,
      textAlign: 'center',
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
    },
  })
);
