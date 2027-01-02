import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { FadingText } from '@/components/FadingText';
import { SoftLight } from '@/components/SoftLight';
import { SCREEN } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { FACT_LABEL, FACT_VALUE, FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { homeInk } from '@/theme/ink';
import { themedStyles } from '@/theme/themedStyles';
import type { FigureTone } from './FigureBlock';

export interface SideFact {
  label: string;
  value: string;
  /** The value's colour, where it says something (owed to you, a gain). */
  color?: string;
  /** A quiet line under the value: how many people. */
  sub?: string;
  /** Money still to pay: its tile is the coral one, as Home's Bills left is. */
  due?: boolean;
}

/** The figure's own text style, for a caller that draws it itself (a counting amount). */
export const splitFigureStyle = themedStyles(() =>
  StyleSheet.create({
    figure: { ...FIGURE, fontFamily: theme.font.body, fontSize: 40, lineHeight: 50 },
    beside: { textAlign: 'left' },
  })
);

/**
 * Beside its facts the figure's column reads from the left; alone or stacked it stays centred. For SplitFigure, and for
 * a caller that draws its own figure or lines in that column.
 */
export function useBesideFacts(hasFacts: boolean) {
  const stacked = useStacked();
  return hasFacts && !stacked && splitFigureStyle.beside;
}

/**
 * A screen's top in two columns, the shape of Home's: the figure on the left, and the one to three facts that explain
 * it as small tiles stacked at its right. `children` (a progress bar, a chart) run across underneath. At large text the
 * figure keeps the full width and the facts follow it, one to a tile.
 */
export function SplitFigure({
  side,
  label,
  figure,
  sub,
  tone = 'ink',
  children,
  style,
  accessible,
  accessibilityLabel,
}: {
  side: SideFact[];
  label: string;
  /** The figure, already formatted, or an element that draws it in `splitFigureStyle.figure`. */
  figure: React.ReactNode;
  sub?: React.ReactNode;
  tone?: FigureTone;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessible?: boolean;
  accessibilityLabel?: string;
}) {
  const stacked = useStacked();
  const beside = useBesideFacts(side.length > 0);
  const color =
    tone === 'bad'
      ? theme.colors.expenseText
      : tone === 'good'
        ? theme.colors.incomeText
        : tone === 'warn'
          ? theme.colors.warnInk
          : theme.colors.textPrimary;
  return (
    <View style={[styles.wrap, style]} accessible={accessible} accessibilityLabel={accessibilityLabel}>
      <View style={[styles.split, stacked && styles.splitStacked]}>
        <View style={[styles.main, stacked && styles.mainStacked]}>
          <SoftLight size={280} height={150} />
          <Text style={[styles.label, beside]}>{label}</Text>
          {typeof figure === 'string' ? (
            <Text
              style={[splitFigureStyle.figure, beside, { color }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.4}
            >
              {figure}
            </Text>
          ) : (
            figure
          )}
          {typeof sub === 'string' ? sub ? <Text style={[styles.sub, beside]}>{sub}</Text> : null : sub}
        </View>
        {side.length > 0 && (
          <View style={[styles.facts, !stacked && styles.side]}>
            {side.map((fact) => (
              <View
                key={fact.label}
                style={[styles.fact, fact.due && styles.due, stacked && styles.factStacked]}
              >
                <Text style={styles.factLabel}>{fact.label}</Text>
                <FadingText
                  text={fact.value}
                  style={[styles.factValue, !!fact.color && { color: fact.color }]}
                  numberOfLines={stacked ? undefined : 1}
                  adjustsFontSizeToFit={!stacked}
                  minimumFontScale={0.6}
                />
                {!!fact.sub && (
                  <Text style={[styles.factSub, stacked && styles.factSubStacked]}>{fact.sub}</Text>
                )}
              </View>
            ))}
          </View>
        )}
      </View>
      {children}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginHorizontal: SCREEN.gutter, paddingTop: theme.layout.screenTopGap, paddingBottom: 4 },
    split: { flexDirection: 'row', alignItems: 'center', columnGap: 8 },
    splitStacked: { flexDirection: 'column', alignItems: 'stretch', rowGap: 12 },
    // As wide as the longest amount asks for, up to a share of the row.
    side: { flexShrink: 1, minWidth: 112, maxWidth: '42%' },
    facts: { rowGap: 8 },
    fact: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.surface,
    },
    due: { backgroundColor: homeInk.dueTile },
    factStacked: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      columnGap: 12,
    },
    factLabel: { ...FACT_LABEL, textAlign: 'left' },
    factValue: { ...FACT_VALUE, textAlign: 'left' },
    factSub: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    factSubStacked: { width: '100%', textAlign: 'right' },
    main: { flex: 1, minWidth: 0 },
    mainStacked: { flex: 0 },
    label: FIGURE_LABEL,
    sub: { ...FIGURE_SUB, fontVariant: ['tabular-nums'] },
  })
);
