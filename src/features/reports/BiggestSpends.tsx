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
import { FoldChevron } from '@/components/FoldChevron';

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
            <Text style={{ fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link }}>
              {expanded ? 'Show less' : `See all ${items.length}`}
            </Text>
            <FoldChevron open={expanded} size={14} color={theme.colors.link} />
          </Pressable>
        ) : (
          <Text style={styles.storyPos}>Top {shown.length}</Text>
        )}
      </View>
      <View>
        {share !== null && (
          <View style={compact.summary}>
            <Text style={compact.foot}>
              <Text style={styles.bigFootStrong}>{share === 0 && together > 0 ? '<1' : share}%</Text> of
              spending{inProgress ? ' so far' : ''}
            </Text>
          </View>
        )}
        <View style={styles.tile}>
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
                {i > 0 && <View style={styles.rowRule} />}
                <CategoryIcon name={cat?.icon ?? 'tag'} color={cat?.color} />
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
    </View>
  );
}

// This list only: the day sheet's rows keep the shared, roomier size.
const compact = themedStyles(() =>
  StyleSheet.create({
    sub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, marginTop: 0 },
    summary: { paddingBottom: 8 },
    foot: { color: theme.colors.textSecondary, fontFamily: theme.font.body, fontSize: 13, lineHeight: 19 },
  })
);
