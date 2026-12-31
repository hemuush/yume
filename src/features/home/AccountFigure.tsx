import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';

/** The sheet's one figure: the account and its kind in small capitals, its balance, and the line that explains it. */
export function AccountFigure({
  name,
  kind,
  figure,
  per,
  owed,
  meta,
}: {
  name: string;
  kind: string;
  figure: string;
  /** What the figure is, for a screen reader: "balance", or an investment's "value". */
  per: string;
  /** Money owed on it: in red, as in Home's list. */
  owed: boolean;
  meta?: string;
}) {
  const stacked = useStacked();
  return (
    <View
      style={styles.figure}
      accessible
      accessibilityLabel={[`${name}, ${kind}, ${per} ${figure}`, meta].filter(Boolean).join('. ')}
    >
      <Text style={FIGURE_LABEL}>
        {name} · {kind}
      </Text>
      <Text
        style={[FIGURE, owed && styles.figureOwed]}
        numberOfLines={stacked ? undefined : 1}
        adjustsFontSizeToFit={!stacked}
        minimumFontScale={0.5}
      >
        {figure}
      </Text>
      {!!meta && <Text style={FIGURE_SUB}>{meta}</Text>}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    figure: { alignItems: 'stretch', gap: 4, paddingTop: 6, paddingBottom: 10 },
    figureOwed: { color: theme.colors.expenseText },
  })
);
