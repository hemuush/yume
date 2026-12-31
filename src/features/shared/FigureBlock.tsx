import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SoftLight } from '@/components/SoftLight';
import { SCREEN } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

export type FigureTone = 'ink' | 'warn' | 'bad' | 'good';

/** A figure's colour: the ink, or the one its money meaning calls for. Read while drawing, so it follows the mode. */
export function figureColor(tone: FigureTone): string {
  if (tone === 'bad') return theme.colors.expenseText;
  if (tone === 'good') return theme.colors.incomeText;
  return tone === 'warn' ? theme.colors.warnInk : theme.colors.textPrimary;
}

/** The figure's own text style, for a caller that draws it itself (a counting amount). */
export { FIGURE as figureStyle };

/**
 * What a Plans screen or sheet leads with: small capitals, one large figure and a line under it, centred. On a page
 * the soft light sits behind it; a sheet (`inSheet`) has none, and no side margin of its own. `children` follow
 * (a progress line, facts).
 */
export function FigureBlock({
  label,
  figure,
  sub,
  tone = 'ink',
  inSheet = false,
  children,
  style,
  accessible,
  accessibilityLabel,
}: {
  label: string;
  /** The figure, already formatted, or an element that draws it in `figureStyle`. */
  figure: React.ReactNode;
  sub?: React.ReactNode;
  tone?: FigureTone;
  inSheet?: boolean;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessible?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <View
      style={[styles.wrap, inSheet && styles.inSheet, style]}
      accessible={accessible}
      accessibilityLabel={accessibilityLabel}
    >
      <View>
        {!inSheet && <SoftLight />}
        <Text style={styles.label}>{label}</Text>
        {typeof figure === 'string' ? (
          <Text
            style={[styles.figure, { color: figureColor(tone) }]}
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
      {children}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginHorizontal: SCREEN.gutter, paddingTop: 20, paddingBottom: 4 },
    inSheet: { marginHorizontal: 0, paddingTop: 8, marginBottom: 12 },
    label: FIGURE_LABEL,
    figure: FIGURE,
    sub: { ...FIGURE_SUB, fontVariant: ['tabular-nums'] },
  })
);
