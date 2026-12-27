import { View, StyleSheet, useWindowDimensions, StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { homeInk } from '@/theme/ink';
import { Text } from '@/components/Text';
import { groupedSurface, SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { themedStyles, themedValue } from '@/theme/themedStyles';

/**
 * The summary card a screen leads with, the flat list card and a row of small facts, shared so every screen's
 * cards are the same size and shape.
 */

export type FactTone = 'good' | 'bad' | 'warn';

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

/** The summary surface a screen leads with. */
export function SummaryCard({
  children,
  style,
  wash,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Home's look: the logo's sky washed down the card, a larger radius and no outline. */
  wash?: boolean;
}) {
  if (!wash) return <View style={[styles.frame, styles.card, style]}>{children}</View>;
  return (
    <LinearGradient
      colors={[homeInk.panelTop, homeInk.panelBottom]}
      style={[styles.frame, styles.card, styles.wash, style]}
    >
      {children}
    </LinearGradient>
  );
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

/** The figure on a washed card: larger, as on Home's month card. */
export const summaryFigureBig = themedStyles(() => ({
  fontFamily: theme.font.bodyBold,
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
      ...theme.shadow.card,
      borderRadius: theme.radius.xl,
    },
    card: {
      marginTop: theme.layout.screenTopGap,
      paddingVertical: 10,
      paddingHorizontal: SCREEN.rowInset,
      gap: 6,
      overflow: 'visible',
    },
    wash: {
      borderWidth: 0,
      borderRadius: theme.radius.xl,
      backgroundColor: 'transparent',
      paddingVertical: 10,
      paddingHorizontal: 14,
      gap: 6,
    },
    facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 8, paddingHorizontal: 0 },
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
