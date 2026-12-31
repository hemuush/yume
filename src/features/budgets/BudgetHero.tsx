import { View, StyleSheet } from 'react-native';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { stateColor, stateTint, type BudgetRowState } from './budgetRowState';

/**
 * The top of a budget's overview: the category and its month, a pill for how it is doing, what is left (or over) in
 * large figures, the bar with its mark for today, and three small facts.
 */
export function BudgetHero({
  hue,
  icon,
  title,
  kicker,
  status,
  state,
  remaining,
  of,
  pct,
  marker,
  facts,
}: {
  hue: string;
  icon: string;
  title: string;
  /** The month, and that it rolls over. */
  kicker: string;
  /** The pill's words; empty for a month with nothing to say. */
  status: string;
  state: BudgetRowState;
  /** The amount left (or over), already formatted. */
  remaining: string;
  /** "left of ₹6,000" or "over of ₹6,000". */
  of: string;
  /** 0–100, how much of the limit is used. */
  pct: number;
  /** Where an even pace would be today, 0–100; none for a month that is over. */
  marker?: number;
  facts: { label: string; value: string }[];
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.top}>
        <CategoryIcon name={icon} color={hue} square={38} size={20} />
        <View style={styles.names}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.kicker}>{kicker}</Text>
        </View>
        {!!status && (
          <View style={[styles.pill, { backgroundColor: stateTint(state) }]}>
            <View style={[styles.dot, { backgroundColor: stateColor(state) }]} />
            <Text style={[styles.pillText, { color: stateColor(state) }]}>{status}</Text>
          </View>
        )}
      </View>
      <View style={styles.lead}>
        <Text style={[styles.amount, state === 'over' && styles.amountOver]}>{remaining}</Text>
        <Text style={styles.of}>{of}</Text>
      </View>
      <View accessible={false} importantForAccessibility="no-hide-descendants">
        <View style={styles.rail}>
          <View style={[styles.used, { width: `${pct}%`, backgroundColor: stateColor(state) }]} />
        </View>
        {marker != null && <View style={[styles.today, { left: `${marker}%` }]} />}
      </View>
      <View style={styles.facts}>
        {facts.map((fact) => (
          <View key={fact.label} style={styles.fact}>
            <Text style={styles.factValue} numberOfLines={1} adjustsFontSizeToFit>
              {fact.value}
            </Text>
            <Text style={styles.factLabel}>{fact.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginBottom: 8 },
    top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    // minWidth, not only a basis, so the row can wrap: the pill drops under a long name.
    names: { flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 140 },
    title: { fontFamily: theme.font.bodyBold, fontSize: 17, color: theme.colors.textPrimary },
    kicker: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: theme.radius.pill,
    },
    dot: { width: 6, height: 6, borderRadius: 3 },
    pillText: { fontFamily: theme.font.bodyBold, fontSize: 12 },
    lead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 7, marginTop: 14 },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 34,
      letterSpacing: -1.3,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    amountOver: { color: theme.colors.expenseText },
    of: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    rail: {
      height: 12,
      borderRadius: 6,
      marginTop: 6,
      overflow: 'hidden',
      backgroundColor: theme.colors.home.control,
    },
    used: { height: 12, borderRadius: 6 },
    today: {
      position: 'absolute',
      top: 3,
      width: 2,
      height: 18,
      marginLeft: -1,
      borderRadius: 1,
      backgroundColor: theme.colors.textPrimary,
      opacity: 0.55,
    },
    facts: { flexDirection: 'row', gap: 6, marginTop: 10 },
    fact: {
      flex: 1,
      minWidth: 0,
      alignItems: 'center',
      paddingVertical: 7,
      paddingHorizontal: 4,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.surface,
    },
    factValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    factLabel: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
  })
);
