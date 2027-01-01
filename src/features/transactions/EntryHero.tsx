import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { CategoryIcon } from '@/components/CategoryIcon';
import { SoftLight } from '@/components/SoftLight';
import { Text } from '@/components/Text';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';

/**
 * The top of Entry details, on the soft light: the category's badge and name, the amount as the one large figure, then the
 * kind, date and account on one line. The category appears here and nowhere else in the sheet, so its name is the link to
 * that category's page when `onPressTitle` is given.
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
      <CategoryIcon name={icon} color={hue} square={28} />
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
      columnGap: 8,
      paddingHorizontal: 12,
      borderRadius: theme.radius.md,
    },
    title: { ...FIGURE_LABEL, flexShrink: 1 },
    amount: { ...FIGURE, alignSelf: 'stretch' },
    meta: { ...FIGURE_SUB, marginTop: 8 },
  })
);
