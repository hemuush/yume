import Feather from '@expo/vector-icons/Feather';
import { chartColor } from '@/lib/categoryTone';
import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { CategoryIcon } from '@/components/CategoryIcon';
import { weekdayDayMonth } from '@/lib/dateLabels';
import { haptics } from '@/lib/haptics';
import { inParent, joinSub, parentNameOf } from '@/lib/categoryLabel';
import { formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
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
 * The period's largest single expenses, in the day card's row; tapping one opens its day.
 * `shareOfMinor` is what the list's total is measured against ("Together 46% of what you've spent so far").
 */
export function BiggestSpends({
  items,
  catById,
  shareOfMinor,
  openIso,
  onOpenDay,
  inProgress,
}: {
  items: LargestExpense[];
  catById: Map<string, Category>;
  shareOfMinor: number;
  /** The day currently open, marked in the list. */
  openIso: string | null;
  onOpenDay: (iso: string) => void;
  /** The period isn't over: "so far". */
  inProgress: boolean;
}) {
  const { accent } = useAccent();
  const { hideAmounts } = usePrivacy();
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, 3);
  if (items.length < BIGGEST_MIN_ENTRIES) return null;
  const together = shown.reduce((s, e) => s + e.amountMinor, 0);
  const share =
    shareOfMinor > 0 && together <= shareOfMinor ? Math.round((together / shareOfMinor) * 100) : null;
  return (
    <View style={styles.bigBlock}>
      <View style={styles.storyHead}>
        <Text style={styles.blockTitle} accessibilityRole="header">
          Biggest spends
        </Text>
        {items.length > 3 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              expanded ? 'Show less, biggest spends' : `See all ${items.length} biggest spends`
            }
            accessibilityState={{ expanded }}
            onPress={() => {
              haptics.tap();
              setExpanded((v) => !v);
            }}
            style={withPressed({ minHeight: 44, flexDirection: 'row', gap: 4, alignItems: 'center' })}
          >
            <Text style={{ fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.link }}>
              {expanded ? 'Show less' : `See all ${items.length}`}
            </Text>
            <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={theme.colors.link} />
          </Pressable>
        ) : (
          <Text style={styles.storyPos}>Top {shown.length}</Text>
        )}
      </View>
      <View style={styles.bigCard}>
        {share !== null && (
          <View style={compact.summary}>
            <Text style={compact.foot}>
              <Text style={styles.bigFootStrong}>{share === 0 && together > 0 ? '<1' : share}%</Text> of
              spending{inProgress ? ' so far' : ''}
            </Text>
            <View style={compact.bar}>
              {shown.map((item) => (
                <View
                  key={item.id}
                  style={{
                    flex: item.amountMinor,
                    backgroundColor: chartColor(
                      (item.categoryId && catById.get(item.categoryId)?.color) || accent
                    ),
                  }}
                />
              ))}
              {shareOfMinor > together && <View style={{ flex: shareOfMinor - together }} />}
            </View>
          </View>
        )}
        {shown.map((e, i) => {
          const cat = e.categoryId ? catById.get(e.categoryId) : undefined;
          const catName = cat?.name ?? 'Expense';
          const note = e.note && e.note !== catName ? e.note : null;
          const day = weekdayDayMonth(e.date);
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
              accessibilityValue={{
                text: formatMaskableMoney(e.amountMinor, {
                  masked: hideAmounts && !!cat?.isSensitive,
                  exact: true,
                }),
              }}
            >
              <CategoryIcon name={cat?.icon ?? 'tag'} color={cat?.color} size={15} square={32} round />
              <View style={styles.dayMid}>
                <Text style={styles.dayName} numberOfLines={2}>
                  {note ?? catName}
                </Text>
                <Text style={[styles.daySub, compact.sub]} numberOfLines={2}>
                  {sub}
                </Text>
              </View>
              <Text style={styles.dayAmt}>
                −<Amount minor={e.amountMinor} sensitive={cat?.isSensitive} exact />
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// This list only: the day sheet's rows keep the shared, roomier size.
const compact = themedStyles(() =>
  StyleSheet.create({
    row: { minHeight: 48, gap: 8, paddingVertical: 6, paddingHorizontal: 12 },
    sub: { fontFamily: theme.font.body, fontSize: 12, marginTop: 1 },
    summary: { paddingHorizontal: 12, paddingVertical: 8, gap: 7 },
    bar: {
      height: 6,
      backgroundColor: theme.colors.inkHairline,
      flexDirection: 'row',
      borderRadius: 3,
      overflow: 'hidden',
      gap: 2,
    },
    foot: { color: theme.colors.textSecondary, fontFamily: theme.font.body, fontSize: 12 },
  })
);
