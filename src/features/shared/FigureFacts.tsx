import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { FadingText } from '@/components/FadingText';
import { Text } from '@/components/Text';
import { FACT_LABEL, FACT_VALUE } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';

export interface FigureFact {
  label: string;
  value: string;
  /** The value's colour, where it says something (owed to you, overspent). */
  color?: string;
  /** A quiet line under the value: a date, how many people. */
  sub?: string;
  /** The line says something by its colour: late (red, as late is everywhere) or better than before (green). */
  subTone?: 'late' | 'good';
  /** Its line is longer than the others' (a comparison): a little more of the width. */
  wide?: boolean;
}

/**
 * Two to four small figures in even columns, under a page's large one or on a tile of their own: the one way the app
 * sets a few facts side by side. At large text they stand one to a line, the name at the left and its figure at the right.
 */
export function FigureFacts({ facts, style }: { facts: FigureFact[]; style?: StyleProp<ViewStyle> }) {
  const stacked = useStacked();
  return (
    // Without lines under them the figures stand on one baseline even where a name takes two lines.
    <View
      style={[styles.row, facts.some((fact) => fact.sub) && styles.top, stacked && styles.stacked, style]}
    >
      {facts.map((fact) => (
        <View key={fact.label} style={[styles.fact, fact.wide && styles.wide, stacked && styles.factStacked]}>
          <Text style={styles.label}>{fact.label}</Text>
          <View style={stacked ? styles.figureStacked : styles.figure}>
            <FadingText
              text={fact.value}
              style={[styles.value, !!fact.color && { color: fact.color }]}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
              minimumFontScale={0.6}
            />
            {!!fact.sub && (
              <Text
                style={[styles.sub, stacked && styles.subStacked, !!fact.subTone && styles[fact.subTone]]}
              >
                {fact.sub}
              </Text>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 16 },
    top: { alignItems: 'flex-start' },
    stacked: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
    fact: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 4, gap: 1 },
    wide: { flex: 1.25 },
    factStacked: {
      flex: 0,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      columnGap: 12,
      paddingHorizontal: 0,
    },
    label: FACT_LABEL,
    figure: { alignSelf: 'stretch', alignItems: 'center' },
    figureStacked: { flexShrink: 1, alignItems: 'flex-end' },
    value: FACT_VALUE,
    sub: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      textAlign: 'center',
      fontVariant: ['tabular-nums'],
      color: theme.colors.textSecondary,
    },
    subStacked: { textAlign: 'right' },
    late: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText },
    good: { color: theme.colors.incomeText },
  })
);
