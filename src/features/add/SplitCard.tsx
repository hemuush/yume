import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { chartColor } from '@/lib/categoryTone';
import { SECTION_TITLE } from '@/constants/textStyles';
import { formatMoneyExact } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { categorySentence, parentNameOf } from '@/lib/categoryLabel';
import { Category } from '@/types';
import { DraftPart, partAmounts, splitProblem, splitProblemText } from './splitDraft';
import { themedStyles } from '@/theme/themedStyles';

/** A category's chart colour, deep enough for a thin line; a part with no category yet is a quiet grey. */
const toneOf = (colour?: string) => (colour ? chartColor(colour) : theme.colors.borderSoft);

/**
 * How a payment divides, as one bar: a segment per part, as wide as its share, in its category's colour.
 */
function SplitMeter({
  parts,
  amounts,
  categories,
}: {
  parts: DraftPart[];
  amounts: number[];
  categories: Category[];
}) {
  return (
    <View style={styles.meter} accessible={false}>
      {parts.map((p, i) =>
        amounts[i] > 0 ? (
          <View
            key={p.key}
            style={{
              flex: amounts[i],
              minWidth: 4,
              borderRadius: 2,
              backgroundColor: toneOf(categories.find((c) => c.id === p.categoryId)?.color),
            }}
          />
        ) : null
      )}
    </View>
  );
}

/**
 * Add's stand-in for the category grid while an entry is split: the parts, Edit split (opens the split
 * page), and for a new entry a way to stop splitting.
 */
export function SplitCard({
  parts,
  totalMinor,
  categories,
  currency,
  onEdit,
  onRemove,
}: {
  parts: DraftPart[];
  totalMinor: number;
  categories: Category[];
  currency: string | undefined;
  onEdit: () => void;
  /** Absent while editing a saved split, which stays a split. */
  onRemove?: () => void;
}) {
  const amounts = partAmounts(totalMinor, parts);
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const labelOf = (categoryId: string | null | undefined) => {
    const cat = categoryId ? categoriesById.get(categoryId) : undefined;
    return cat ? categorySentence(cat.name, parentNameOf(categoryId, categoriesById)) : undefined;
  };
  const nameOf = (key: string) => labelOf(parts.find((p) => p.key === key)?.categoryId) ?? 'this part';
  const problem = splitProblem(totalMinor, parts);
  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <View style={styles.head}>
          <Text style={styles.eyebrow}>Split {parts.length} ways</Text>
          <Pressable
            onPress={onEdit}
            hitSlop={8}
            style={withPressed(styles.edit)}
            accessibilityRole="button"
            accessibilityLabel="Edit split"
          >
            <Text style={styles.editText}>Edit split</Text>
          </Pressable>
        </View>
        <SplitMeter parts={parts} amounts={amounts} categories={categories} />
        <View style={styles.lines}>
          {parts.map((p, i) => {
            const cat = categories.find((c) => c.id === p.categoryId);
            return (
              <View key={p.key} style={styles.line}>
                <View style={[styles.dot, { backgroundColor: toneOf(cat?.color) }]} />
                <Text style={styles.name} numberOfLines={2}>
                  {labelOf(p.categoryId) ?? 'No category yet'}
                </Text>
                <Text style={styles.amount}>{formatMoneyExact(Math.max(0, amounts[i]), currency)}</Text>
              </View>
            );
          })}
        </View>
        {problem && (
          // The payment was changed on Add to less than the other parts: say what's off.
          <Text style={styles.problem}>
            {splitProblemText(problem, parts, nameOf, (m) => formatMoneyExact(m, currency))}. Tap Edit split.
          </Text>
        )}
      </View>
      {onRemove && (
        <Pressable
          onPress={onRemove}
          hitSlop={8}
          style={withPressed(styles.remove)}
          accessibilityRole="button"
        >
          <Text style={styles.removeText}>Don&rsquo;t split</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    meter: {
      flexDirection: 'row',
      gap: 2,
      height: 4,
    },
    wrap: { marginBottom: 16 },
    card: { gap: 12 },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    eyebrow: SECTION_TITLE,
    edit: { minHeight: 44, justifyContent: 'center' },
    editText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    lines: { gap: 8 },
    line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    dot: { width: 6, height: 6, borderRadius: 3 },
    name: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    amount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    problem: { fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.expenseText },
    remove: {
      alignSelf: 'center',
      minHeight: 44,
      justifyContent: 'center',
      marginTop: 12,
      paddingVertical: 4,
    },
    removeText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
  })
);
