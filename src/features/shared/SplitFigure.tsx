import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { FadingText } from '@/components/FadingText';
import { SoftLight } from '@/components/SoftLight';
import { SCREEN } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { FACT_VALUE, FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import type { FigureTone } from './FigureBlock';

export interface SideFact {
  label: string;
  value: string;
  /** The value's colour, where it says something (owed to you, a gain). */
  color?: string;
  /** A quiet line under the value: how many people. */
  sub?: string;
}

/** The figure's own text style, for a caller that draws it itself (a counting amount). */
export const splitFigureStyle = themedStyles(() =>
  StyleSheet.create({
    figure: { ...FIGURE, fontFamily: theme.font.body, fontSize: 40, lineHeight: 50 },
  })
);

/**
 * A screen's top in two columns, the shape of Home's: one or two small facts stacked on the left, the figure they
 * explain on the right. `children` (a progress bar, a chart) run across underneath. On a narrow phone or at large
 * text the figure leads and the facts follow it, one to a line.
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
        {side.length > 0 && (
          <View style={!stacked && styles.side}>
            {side.map((fact) => (
              <View key={fact.label} style={[styles.fact, stacked && styles.factStacked]}>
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
        <View style={[styles.main, stacked && styles.mainStacked]}>
          <SoftLight size={280} height={150} />
          <Text style={styles.label}>{label}</Text>
          {typeof figure === 'string' ? (
            <Text
              style={[splitFigureStyle.figure, { color }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.4}
            >
              {figure}
            </Text>
          ) : (
            figure
          )}
          {typeof sub === 'string' ? sub ? <Text style={styles.sub}>{sub}</Text> : null : sub}
        </View>
      </View>
      {children}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginHorizontal: SCREEN.gutter, paddingTop: theme.layout.screenTopGap, paddingBottom: 4 },
    split: { flexDirection: 'row', alignItems: 'center', columnGap: 12 },
    // Reversed so the figure leads when the columns become rows.
    splitStacked: { flexDirection: 'column-reverse', alignItems: 'stretch', rowGap: 12 },
    side: { width: 112, rowGap: 4 },
    fact: { minHeight: 40, justifyContent: 'center' },
    factStacked: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      columnGap: 12,
    },
    factLabel: { ...FIGURE_LABEL, textAlign: 'left' },
    factValue: { ...FACT_VALUE },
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
