import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { SoftLight } from '@/components/SoftLight';
import { Text } from '@/components/Text';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { categoryTone } from '@/lib/categoryTone';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';

/**
 * The top of Entry details, on the soft light: the category's thin icon and name in small capitals, the amount as the one large
 * figure, a short accent rule, then the kind, date and account on one line. The category appears here and nowhere else
 * in the sheet, so its name is the link to that category's page when `onPressTitle` is given.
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
  /** Makes the name a button, with a small chevron after it. */
  onPressTitle?: () => void;
  /** The screen-reader name of that button. */
  titleLabel?: string;
}) {
  const { accent } = useAccent();
  const name = (
    <>
      <CategoryGlyph name={icon} size={16} color={categoryTone(hue)?.glyph ?? theme.colors.ink} />
      <Text style={styles.title} numberOfLines={3}>
        {title}
      </Text>
      {onPressTitle && <Feather name="chevron-right" size={14} color={theme.colors.textSecondary} />}
    </>
  );
  return (
    <View style={styles.hero}>
      <SoftLight size={340} />
      {onPressTitle ? (
        <Pressable
          onPress={onPressTitle}
          accessibilityRole="button"
          accessibilityLabel={titleLabel}
          style={withPressedTint(accent, styles.identity)}
        >
          {name}
        </Pressable>
      ) : (
        <View style={styles.identity}>{name}</View>
      )}
      <Text
        style={[styles.amount, { color: amountColor }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
      >
        {amount}
      </Text>
      <View style={styles.rule} />
      <Text style={styles.meta}>
        <Text>{kicker}</Text>
        {' · '}
        <Text>{meta}</Text>
      </Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hero: { alignItems: 'center', paddingTop: 16, paddingBottom: 28 },
    identity: {
      maxWidth: '100%',
      minHeight: theme.accessibility.minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 12,
      borderRadius: theme.radius.md,
    },
    title: { ...FIGURE_LABEL, flexShrink: 1 },
    amount: { ...FIGURE, alignSelf: 'stretch' },
    rule: { width: 48, height: 2, borderRadius: 1, marginTop: 10, backgroundColor: theme.colors.today },
    meta: { ...FIGURE_SUB, marginTop: 14 },
  })
);
