import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { FIGURE_LABEL } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';

export interface FigureFact {
  label: string;
  value: string;
  color?: string;
}

/** Two to four small facts under a figure, in even columns like Home's; one to a line at large text. */
export function FigureFacts({ facts }: { facts: FigureFact[] }) {
  const stacked = useStacked();
  return (
    <View style={[styles.row, stacked && styles.stacked]}>
      {facts.map((fact) => (
        <View key={fact.label} style={[styles.fact, stacked && styles.factStacked]}>
          <Text style={styles.label}>{fact.label}</Text>
          <Text
            style={[styles.value, !!fact.color && { color: fact.color }]}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          >
            {fact.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 16 },
    stacked: { flexDirection: 'column', alignItems: 'stretch', gap: 6 },
    fact: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 4 },
    factStacked: {
      flex: 0,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      gap: 4,
      paddingHorizontal: 0,
    },
    label: { ...FIGURE_LABEL, fontSize: 12, lineHeight: 17 },
    value: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 21,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
  })
);
