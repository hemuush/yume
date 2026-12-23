import { View, StyleSheet } from 'react-native';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { Text } from '@/components/Text';
import { LimitMeter, type LimitMeterTone } from '@/components/LimitMeter';
import { LeftTrend } from './LeftTrend';
import { theme } from '@/constants/theme';
import { categoryTone } from '@/lib/categoryTone';
import { themedStyles } from '@/theme/themedStyles';

/**
 * The top card of an opened budget, on a pale wash of its category's colour (red once it is over): what is left,
 * what was spent of the limit, how it went down day by day (the meter until there are a few days of it), and in a sentence how the rest of the month looks.
 */
export function BudgetHero({
  hue,
  icon,
  kicker,
  remaining,
  over,
  pct,
  tone,
  marker,
  animKey,
  spent,
  limit,
  extra,
  outlook,
  trend,
  daysInMonth,
}: {
  hue: string;
  icon: string;
  kicker: string;
  /** The amount left (or over), already formatted with its word: "₹1,100 left". */
  remaining: string;
  over: boolean;
  /** 0–100, how much of the limit is used. */
  pct: number;
  tone: LimitMeterTone;
  /** Where an even pace would be today, 0–100; none for a month that is over. */
  marker?: number;
  animKey: string;
  spent: string;
  limit: string;
  /** What else makes up the limit ("₹500 rolled over"). */
  extra?: string;
  outlook: string;
  /** What was left day by day; drawn in place of the meter once there are a few days of it. */
  trend?: number[];
  daysInMonth: number;
}) {
  const pair = categoryTone(hue);
  const ink = pair?.glyph ?? theme.colors.ink;
  const drawn = !!trend && trend.length > 2;
  const spentLine = (
    <Text style={styles.spent}>
      <Text style={styles.spentFigure}>{spent}</Text> of {limit} spent
      {extra ? `, ${extra}` : ''}
    </Text>
  );
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: over ? theme.colors.expenseTint : (pair?.fill ?? theme.colors.surfaceAlt) },
      ]}
    >
      <View style={styles.top}>
        <View style={styles.lead}>
          <Text style={styles.kicker}>{kicker}</Text>
          <Text style={[styles.amount, over && styles.bad]}>{remaining}</Text>
          {drawn && spentLine}
        </View>
        {drawn ? (
          <LeftTrend trend={trend} daysInMonth={daysInMonth} color={over ? theme.colors.expenseText : ink} />
        ) : (
          <CategoryGlyph name={icon} size={24} color={ink} />
        )}
      </View>
      {!drawn && (
        <View style={styles.meter}>
          <LimitMeter
            pct={pct}
            tone={tone}
            marker={marker}
            animKey={animKey}
            trackColor={theme.colors.glass}
            height={8}
          />
        </View>
      )}
      {!drawn && spentLine}
      <Text style={[styles.outlook, over ? styles.bad : tone === 'near' && styles.low]}>{outlook}</Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      borderRadius: theme.radius.xl,
      paddingHorizontal: 14,
      paddingVertical: 12,
      marginBottom: 8,
    },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
    lead: { flexShrink: 1, minWidth: 0 },
    kicker: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 22,
      lineHeight: 26,
      letterSpacing: -0.6,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    bad: { color: theme.colors.expenseText },
    low: { color: theme.colors.warnInk },
    meter: { marginTop: 10, marginBottom: 10 },
    spent: { fontFamily: theme.font.body, fontSize: 13, lineHeight: 18, color: theme.colors.textSecondary },
    spentFigure: {
      fontFamily: theme.font.bodyMedium,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    outlook: {
      marginTop: 6,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 18,
      color: theme.colors.textPrimary,
    },
  })
);
