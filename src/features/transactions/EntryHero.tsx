import { View, Pressable, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Feather from '@expo/vector-icons/Feather';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { shade } from '@/lib/color';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';
import { softTint } from '@/components/softTint';
import { useStacked } from '@/hooks/useStacked';

/**
 * The top card of Entry details: the category's icon, name and kind on the left, the amount on the right, and the
 * date and account on one line below. The category appears here and nowhere else in the sheet, so the name is the
 * link to that category's page when `onPressTitle` is given.
 */
export function EntryHero({
  hue,
  icon,
  title,
  kicker,
  amount,
  amountColor,
  meta,
  onPressTitle,
  titleLabel,
}: {
  hue: string;
  icon: string;
  title: string;
  kicker: string;
  /** An <Amount> (or text) so hidden amounts stay hidden. */
  amount: React.ReactNode;
  amountColor: string;
  meta: string;
  /** Makes the icon and name a button, with a small chevron after the name. */
  onPressTitle?: () => void;
  /** The screen-reader name of that button. */
  titleLabel?: string;
}) {
  const { accent } = useAccent();
  const stacked = useStacked();
  const identity = (
    <>
      <View style={styles.icon}>
        <CategoryGlyph name={icon} size={19} color={shade(hue, 30, 10)} />
      </View>
      <View style={styles.names}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          {onPressTitle && <Feather name="chevron-right" size={16} color={theme.colors.textSecondary} />}
        </View>
        <Text style={styles.kicker}>{kicker}</Text>
      </View>
    </>
  );
  return (
    <View style={styles.card}>
      <LinearGradient
        pointerEvents="none"
        colors={[softTint(hue, 0.19), softTint(hue, 0)]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.top, stacked && styles.topStacked]}>
        {onPressTitle ? (
          <Pressable
            onPress={onPressTitle}
            accessibilityRole="button"
            accessibilityLabel={titleLabel}
            style={withPressedTint(accent, [styles.identity, stacked && styles.identityStacked])}
          >
            {identity}
          </Pressable>
        ) : (
          <View style={[styles.identity, stacked && styles.identityStacked]}>{identity}</View>
        )}
        <Text style={[styles.amount, { color: amountColor }]}>{amount}</Text>
      </View>
      <Text style={styles.meta}>{meta}</Text>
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
    // Wraps under the name when the amount is wide or the text is enlarged.
    top: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    topStacked: { flexDirection: 'column', alignItems: 'stretch', flexWrap: 'nowrap' },
    identity: {
      flexGrow: 1,
      flexShrink: 1,
      // minWidth, not only a basis: Yoga gives the one flexible child of a row a basis of 0, so the row never wrapped.
      flexBasis: 150,
      minWidth: 150,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: theme.accessibility.minTouchTarget,
      borderRadius: theme.radius.md,
    },
    identityStacked: { flexBasis: 'auto' },
    icon: {
      width: 34,
      height: 34,
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.control,
    },
    names: { flex: 1, minWidth: 0 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    title: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    kicker: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 22,
      lineHeight: 28,
      fontVariant: ['tabular-nums'],
    },
    meta: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 18,
      color: theme.colors.textSecondary,
      marginTop: 8,
      paddingTop: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.inkHairline,
    },
  })
);
