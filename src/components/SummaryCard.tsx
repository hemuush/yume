import { View, StyleSheet, useWindowDimensions, StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { homeInk } from '@/features/home/homeInk';
import { Text } from '@/components/Text';
import { groupedSurface, SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { themedStyles, themedValue } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

/**
 * The flat summary card a screen leads with (Home, Activity, Reports, Loans, and now Budgets, Recurring,
 * Investments and Friends & family): a small label over a 20 px figure with a side note, one slim bar, then a row
 * of facts. The pieces are shared so every screen's first card is the same size and shape.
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

/** The label over the figure on the left, and a short note on the right (see SummarySide). */
export function SummaryTop({
  label,
  figure,
  side,
}: {
  label: string;
  /** The figure, usually a CountUpAmount styled with `summaryFigure`. */
  figure: React.ReactNode;
  side?: React.ReactNode;
}) {
  const stacked = useStacked();
  return (
    <View style={[styles.top, stacked && styles.topStacked]}>
      <View style={styles.topMain}>
        <Text style={styles.label}>{label}</Text>
        {figure}
      </View>
      {side}
    </View>
  );
}

/** A bold line over a muted one, right-aligned beside the figure. */
export function SummarySide({ main, note, tone }: { main: string; note?: string; tone?: FactTone }) {
  const stacked = useStacked();
  return (
    <View style={[styles.side, stacked && styles.sideStacked]}>
      <Text style={[styles.sideMain, stacked && styles.sideTextStacked, !!tone && { color: TONE[tone] }]}>
        {main}
      </Text>
      {!!note && <Text style={[styles.sideNote, stacked && styles.sideTextStacked]}>{note}</Text>}
    </View>
  );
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

/** A slim bar split into coloured parts by weight; decorative, so hidden from screen readers. */
export function SummarySplit({ parts }: { parts: { key: string; weight: number; color: string }[] }) {
  const shown = parts.filter((p) => p.weight > 0);
  if (shown.length === 0) return null;
  return (
    <View style={styles.split} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shown.map((p) => (
        <View key={p.key} style={[styles.segment, { flexGrow: p.weight, backgroundColor: p.color }]} />
      ))}
    </View>
  );
}

/** The figure's text style: pass it to CountUpAmount or a Text. */
export const summaryFigure = themedStyles(() => ({
  fontFamily: theme.font.bodyMedium,
  fontSize: 22,
  lineHeight: 26,
  letterSpacing: -0.2,
  fontVariant: ['tabular-nums'] as 'tabular-nums'[],
  color: theme.colors.textPrimary,
}));

/** The figure on a washed card: larger, as on Home's month card. */
export const summaryFigureBig = themedStyles(() => ({
  fontFamily: theme.font.bodyBold,
  fontSize: 30,
  lineHeight: 36,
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
      paddingVertical: 14,
      paddingHorizontal: SCREEN.rowInset,
      gap: 8,
      overflow: 'visible',
    },
    wash: {
      borderWidth: 0,
      borderRadius: 24,
      backgroundColor: 'transparent',
      paddingVertical: 12,
      paddingHorizontal: 14,
      gap: 6,
    },
    top: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      columnGap: 12,
      rowGap: 4,
      paddingHorizontal: 0,
    },
    topMain: { flexShrink: 1, minWidth: 0 },
    topStacked: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch' },
    label: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textSecondary },
    side: { flexShrink: 1, alignItems: 'flex-end' },
    sideStacked: { alignItems: 'flex-start' },
    sideTextStacked: { textAlign: 'left' },
    sideMain: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
      textAlign: 'right',
    },
    sideNote: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      textAlign: 'right',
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
    split: { flexDirection: 'row', gap: 3, height: 8, borderRadius: 4, overflow: 'hidden' },
    segment: { flexBasis: 0, minWidth: 6, height: 8, borderRadius: 4 },
  })
);
