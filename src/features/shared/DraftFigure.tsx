import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { FigureBlock, figureStyle } from './FigureBlock';

/**
 * The thing being set up or paid (a loan, a budget, a person's balance) at the top of its sheet: its name in small
 * capitals, the one worked-out figure, then what the figure is and a line of detail. Whatever is typed into a field
 * below is not repeated here. Without `per` there is no figure: the name leads instead.
 */
export function DraftFigure({
  title,
  kicker,
  figure,
  figureColor,
  per,
  meta,
  nameLeads = false,
}: {
  title: string;
  /** "9.5% · 20 years", empty until either is filled in. */
  kicker: string;
  /** The formatted figure, or undefined until it can be worked out. Shown with `per`. */
  figure?: string;
  /** Overrides the figure's colour, for money owed one way or the other. */
  figureColor?: string;
  /** The small words under the figure: "a month", "target". Leave out for no figure at all. */
  per?: string;
  /** A second line; omit when there is nothing to say yet. */
  meta?: string;
  /** With no figure to lead: the name takes its place, under the kicker (a new account). */
  nameLeads?: boolean;
}) {
  if (per === undefined && nameLeads)
    return <FigureBlock inSheet label={kicker || ' '} figure={title} sub={meta} />;
  if (per === undefined)
    return (
      <View style={styles.plain}>
        <Text style={styles.name}>{title}</Text>
        {!!kicker && <Text style={styles.sub}>{kicker}</Text>}
        {!!meta && <Text style={styles.sub}>{meta}</Text>}
      </View>
    );
  return (
    <FigureBlock
      inSheet
      label={title}
      figure={
        <Text
          style={[figureStyle, !!figureColor && { color: figureColor }, !figure && styles.waiting]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {figure ?? '–'}
        </Text>
      }
      sub={
        <View style={styles.line}>
          <Text style={styles.sub}>{per}</Text>
          {!!kicker && <Text style={styles.sub}>·</Text>}
          {!!kicker && <Text style={styles.sub}>{kicker}</Text>}
        </View>
      }
    >
      {!!meta && <Text style={styles.sub}>{meta}</Text>}
    </FigureBlock>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    plain: { alignItems: 'center', paddingTop: 4, marginBottom: theme.space.group, gap: 2 },
    name: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      lineHeight: 24,
      textAlign: 'center',
      color: theme.colors.textPrimary,
    },
    waiting: { color: theme.colors.textMuted },
    line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 5 },
    sub: { ...FIGURE_SUB, fontVariant: ['tabular-nums'] },
  })
);
