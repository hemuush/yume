import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { shade } from '@/lib/color';
import { themedStyles } from '@/theme/themedStyles';
import { softTint } from '@/components/softTint';

/**
 * The thing being set up (a loan, a goal), as a slim card: its name and a line of detail on the left, one worked-out
 * figure on the right (a loan's monthly EMI, a goal's target), and one line under it. Whatever was typed into a
 * field below is not repeated here.
 */
export function DraftCard({
  hue,
  icon,
  title,
  kicker,
  figure,
  figureColor,
  per,
  meta,
}: {
  hue: string;
  icon: string;
  title: string;
  /** "9.5% · 20 years", empty until either is filled in. */
  kicker: string;
  /** The formatted figure, or undefined until it can be worked out. Shown with `per`. */
  figure?: string;
  /** Overrides the figure's colour, for money that is owed (red). */
  figureColor?: string;
  /** The small word under the figure: "a month", "target". Leave out for a card with no figure at all. */
  per?: string;
  /** The line under the card; omit when there is nothing to say yet. */
  meta?: string;
}) {
  return (
    <View style={styles.card}>
      <LinearGradient
        pointerEvents="none"
        colors={[softTint(hue, 0.19), softTint(hue, 0)]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {/* Wraps under the name when the amount is wide or the text is enlarged. */}
      <View style={styles.top}>
        <View style={styles.identity}>
          <View style={[styles.icon, { backgroundColor: theme.colors.glass }]}>
            <CategoryGlyph name={icon} size={19} color={shade(hue, 30, 10)} />
          </View>
          <View style={styles.names}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.kicker}>{kicker || ' '}</Text>
          </View>
        </View>
        {per !== undefined && (
          <View style={styles.emi}>
            <Text style={[styles.amount, figureColor ? { color: figureColor } : null]}>{figure ?? '–'}</Text>
            <Text style={styles.per}>{per}</Text>
          </View>
        )}
      </View>
      {!!meta && <Text style={styles.meta}>{meta}</Text>}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      borderRadius: theme.radius.lg,
      paddingHorizontal: 14,
      paddingVertical: 12,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
      marginBottom: 8,
    },
    top: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    identity: {
      flexGrow: 1,
      flexShrink: 1,
      // minWidth, not only a basis: Yoga gives the one flexible child of a row a basis of 0, so the row never wrapped.
      flexBasis: 150,
      minWidth: 150,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    icon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
    names: { flex: 1, minWidth: 0 },
    title: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    kicker: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
    emi: { alignItems: 'flex-end' },
    amount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 22,
      lineHeight: 26,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    per: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 15, color: theme.colors.textSecondary },
    meta: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 18,
      color: theme.colors.textSecondary,
      marginTop: 8,
    },
  })
);
