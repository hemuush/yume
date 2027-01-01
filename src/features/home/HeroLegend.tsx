import { View, Pressable, StyleSheet } from 'react-native';
import { AccentRule } from '@/components/AccentRule';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { FIGURE_LABEL } from '@/constants/textStyles';
import { withPressed } from '@/lib/pressed';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';
import { SIDE_COLUMN } from './MonthDial';

export interface LegendItem {
  key: string;
  label: string;
  minor: number;
  /** "66%", "<1%": its share of what the month had to spend. */
  share?: string;
  onPress?: () => void;
  expanded?: boolean;
  /** What tapping it does, read after its name. */
  hint?: string;
  /** The selected row also supplies the headline figure. */
  selected?: boolean;
}

/** The month's figures as columns under the ring, fine rules between them; one under another at large text. */
export function HeroLegend({ items, column = false }: { items: LegendItem[]; column?: boolean }) {
  const stacked = useStacked();
  return (
    <View style={[legendStyles.list, stacked && legendStyles.listStacked, column && legendStyles.column]}>
      {items.map((it, i) => {
        const Container = it.onPress ? Pressable : View;
        const amount = formatMoney(it.minor);
        const box = [
          legendStyles.metric,
          i > 0 && !column && legendStyles.metricRule,
          column && legendStyles.metricColumn,
          column && i > 0 && legendStyles.metricStackedRule,
          stacked && legendStyles.metricStacked,
          stacked && i > 0 && legendStyles.metricStackedRule,
        ];
        return (
          <Container
            key={it.key}
            onPress={it.onPress}
            accessibilityRole={it.onPress ? 'button' : undefined}
            accessibilityState={it.onPress ? { expanded: it.expanded, selected: it.selected } : undefined}
            accessibilityHint={it.onPress ? it.hint : undefined}
            accessible
            accessibilityLabel={it.share ? `${it.label}, ${amount}, ${it.share}` : `${it.label}, ${amount}`}
            style={it.onPress ? withPressed(box) : box}
          >
            <Text style={[legendStyles.label, it.selected && legendStyles.labelSelected]}>{it.label}</Text>
            <Text
              style={[legendStyles.amount, stacked && legendStyles.amountStacked]}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
              minimumFontScale={0.6}
            >
              {amount}
            </Text>
            {/* Always there, so picking a figure moves nothing. */}
            {!stacked && !column && <AccentRule style={!it.selected && legendStyles.ruleOff} />}
          </Container>
        );
      })}
    </View>
  );
}

export const legendStyles = themedStyles(() =>
  StyleSheet.create({
    list: { flexDirection: 'row', justifyContent: 'center', marginTop: 4 },
    column: { flexDirection: 'column', width: SIDE_COLUMN, marginTop: 0 },
    metricColumn: { flex: 0, alignItems: 'flex-start', paddingHorizontal: 0, paddingVertical: 10 },
    listStacked: { flexDirection: 'column' },
    metric: {
      flex: 1,
      // Two figures stay as wide as three would be, side by side in the middle.
      maxWidth: 130,
      minWidth: 0,
      minHeight: 48,
      paddingVertical: 2,
      paddingHorizontal: 4,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
    },
    metricRule: { borderLeftWidth: 1, borderLeftColor: theme.colors.borderSoft },
    metricStacked: {
      flex: 0,
      maxWidth: undefined,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      columnGap: 12,
      paddingHorizontal: 0,
      borderLeftWidth: 0,
    },
    metricStackedRule: {
      borderTopWidth: 1,
      borderTopColor: theme.colors.borderSoft,
    },
    label: { ...FIGURE_LABEL, flexShrink: 1, letterSpacing: 2 },
    labelSelected: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    amount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 17,
      lineHeight: 22,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    amountStacked: { flexShrink: 1, textAlign: 'right' },
    ruleOff: { opacity: 0 },
  })
);
