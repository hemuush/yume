import { View, StyleSheet } from 'react-native';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Text } from '@/components/Text';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * The thing being set up (an account, a backup) at the top of its sheet, flat on the page: its icon, its name in small capitals
 * over one large figure (an account's balance), then what the figure is and a line under it. With no figure the name is
 * the large line. Whatever is typed into a field below is not repeated here.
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
  /** The thing's own colour: its line icon is drawn in a deep shade of it. */
  hue: string;
  icon: string;
  title: string;
  /** "9.5% · 20 years", empty until either is filled in. */
  kicker: string;
  /** The formatted figure, or undefined until it can be worked out. Shown with `per`. */
  figure?: string;
  /** Overrides the figure's colour, for money that is owed (red). */
  figureColor?: string;
  /** The small word under the figure: "a month", "target". Leave out for no figure at all. */
  per?: string;
  /** The last line; omit when there is nothing to say yet. */
  meta?: string;
}) {
  const mark = (
    <View style={styles.icon}>
      <CategoryIcon name={icon} color={hue} size={22} square={24} />
    </View>
  );
  if (per === undefined)
    return (
      <View style={styles.wrap}>
        {mark}
        {!!kicker && <Text style={styles.label}>{kicker}</Text>}
        <Text style={styles.name} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>
          {title}
        </Text>
        {!!meta && <Text style={styles.sub}>{meta}</Text>}
      </View>
    );
  return (
    <View style={styles.wrap}>
      {mark}
      <Text style={styles.label}>{title}</Text>
      <Text
        style={[styles.figure, !!figureColor && { color: figureColor }, !figure && styles.waiting]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.4}
      >
        {figure ?? '–'}
      </Text>
      <View style={styles.line}>
        <Text style={styles.sub}>{per}</Text>
        {!!kicker && <Text style={styles.sub}>·</Text>}
        {!!kicker && <Text style={styles.sub}>{kicker}</Text>}
      </View>
      {!!meta && <Text style={styles.sub}>{meta}</Text>}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { paddingTop: 8, paddingBottom: 4, marginBottom: 12 },
    icon: { alignItems: 'center', marginBottom: 10 },
    label: FIGURE_LABEL,
    figure: FIGURE,
    name: { ...FIGURE, fontFamily: theme.font.body, fontSize: 34, lineHeight: 42, letterSpacing: -0.6 },
    waiting: { color: theme.colors.textMuted },
    line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 5 },
    sub: { ...FIGURE_SUB, fontVariant: ['tabular-nums'] },
  })
);
