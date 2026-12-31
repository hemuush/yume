import { View, StyleSheet, useWindowDimensions, StyleProp, ViewStyle } from 'react-native';
import { Text } from '@/components/Text';
import { groupedSurface, SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { themedStyles, themedValue } from '@/theme/themedStyles';

/**
 * The summary card a screen leads with, the flat list card and a row of small facts, shared so every screen's
 * cards are the same size and shape.
 */

type FactTone = 'good' | 'bad' | 'warn';

export interface SummaryFact {
  label: string;
  value: string;
  tone?: FactTone;
}

const TONE = themedValue<Record<FactTone, string>>(() => ({
  good: theme.colors.incomeText,
  bad: theme.colors.expenseText,
  warn: theme.colors.warnInk,
}));

/** The summary a screen leads with: its figure and facts straight on the page. */
export function SummaryCard({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.frame, styles.card, style]}>{children}</View>;
}

/** A single surface holding related rows, separated by their own dividers. */
export function ListCard({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.frame, style]}>{children}</View>;
}

/** Small label-and-value facts in a wrapping row; a column keeps its width as text grows and the row wraps. */
export function SummaryFacts({ facts }: { facts: SummaryFact[] }) {
  const { fontScale } = useWindowDimensions();
  if (facts.length === 0) return null;
  const basis = Math.round(84 * Math.min(2, Math.max(1, fontScale)));
  return (
    <View style={styles.facts}>
      {facts.map((fact) => (
        <View key={fact.label} style={[styles.fact, { flexBasis: basis }]}>
          <Text style={styles.factLabel}>{fact.label}</Text>
          <Text style={[styles.factValue, !!fact.tone && { color: TONE[fact.tone] }]}>{fact.value}</Text>
        </View>
      ))}
    </View>
  );
}

/** The screen's main figure: large and light, as on Home. */
export const summaryFigureBig = themedStyles(() => ({
  fontFamily: theme.font.body,
  fontSize: 28,
  lineHeight: 34,
  letterSpacing: -0.6,
  fontVariant: ['tabular-nums'] as 'tabular-nums'[],
  color: theme.colors.textPrimary,
}));

/** A short line of supporting text inside the card. */
export const summaryNote = themedValue(() => ({
  fontFamily: theme.font.body,
  fontSize: 12,
  lineHeight: 17,
  color: theme.colors.textSecondary,
}));

const styles = themedStyles(() =>
  StyleSheet.create({
    frame: {
      marginHorizontal: SCREEN.gutter,
      ...groupedSurface.frame,
    },
    card: {
      marginTop: theme.layout.screenTopGap,
      paddingVertical: 10,
      paddingHorizontal: SCREEN.rowInset,
      gap: 6,
      overflow: 'visible',
    },
    facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 8 },
    fact: { flexGrow: 1, minWidth: 0 },
    factLabel: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    factValue: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
  })
);
