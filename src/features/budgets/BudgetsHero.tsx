import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { FIGURE_SUB } from '@/constants/textStyles';
import { FigureBlock } from '@/features/shared/FigureBlock';
import { ProgressRule } from '@/features/shared/ProgressRule';
import { formatMoney, formatMoneyExact } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { stateColor, type BudgetRowState } from './budgetRowState';
import type { BudgetsHeroFigures } from './budgetsOverview';

/**
 * What Budgets leads with: what is left (or over) across all limits, the limit and what a day allows under it, then
 * one line of what is used with a mark where an even spend would be today, what was spent and how the month is doing.
 */
export function BudgetsHero({ figures: h }: { figures: BudgetsHeroFigures }) {
  const over = h.spentMinor > h.limitMinor;
  const daysLeft = h.daysLeft === 0 ? 'last day' : `${h.daysLeft} ${h.daysLeft === 1 ? 'day' : 'days'} left`;
  const evenPaceMinor = Math.round((h.limitMinor * h.expectedPct) / 100);
  const tone: BudgetRowState = h.overCount > 0 || over ? 'over' : h.tone;
  const status = over
    ? 'Over budget'
    : h.overCount > 0
      ? `${h.overCount} over`
      : h.tone === 'ahead'
        ? 'Ahead of pace'
        : 'On track';
  const usedPct = h.limitMinor > 0 ? Math.min(100, (h.spentMinor / h.limitMinor) * 100) : 0;
  const bar = over ? 'over' : usedPct > h.expectedPct + 10 ? 'ahead' : 'ok';
  const figure = formatMoneyExact(over ? h.overMinor : h.leftMinor);
  // Nothing is left to spread once over; on the last day there are no days to spread it over.
  const perDay = h.perDayMinor != null ? formatMoney(h.perDayMinor) : h.leftMinor <= 0 ? formatMoney(0) : '—';
  const allowance = h.perDayMinor != null ? ` ${perDay} a day, ${daysLeft}.` : '';
  const spoken = `${over ? 'Over' : 'Left'} this month, ${figure}. ${formatMoneyExact(h.spentMinor)} spent of ${formatMoneyExact(h.limitMinor)}. An even month would be at ${formatMoney(evenPaceMinor)} by today.${allowance} ${status}.`;
  return (
    <FigureBlock
      label={over ? 'Over this month' : 'Left this month'}
      figure={figure}
      tone={over ? 'bad' : 'ink'}
      accessible
      accessibilityLabel={spoken}
      sub={
        <Text style={styles.sub}>
          <Text>{`of ${formatMoneyExact(h.limitMinor)}`}</Text>
          {' · '}
          <Text>{`${perDay} a day · ${daysLeft}`}</Text>
        </Text>
      }
    >
      <View style={styles.progress}>
        <ProgressRule
          animKey="budgets-hero"
          size="figure"
          pct={usedPct}
          color={stateColor(bar)}
          today={h.expectedPct}
        />
        <View style={styles.foot}>
          <Text style={styles.footText}>{`${formatMoneyExact(h.spentMinor)} spent`}</Text>
          <Text style={[styles.footText, styles.status, tone !== 'ok' && { color: stateColor(tone) }]}>
            {status}
          </Text>
        </View>
      </View>
      {!!h.nestedCount && <Text style={styles.note}>Subcategory limits count inside their parent’s.</Text>}
    </FigureBlock>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    sub: { ...FIGURE_SUB, fontVariant: ['tabular-nums'] },
    progress: { marginTop: 24, marginHorizontal: 24 },
    foot: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      columnGap: 8,
      rowGap: 2,
      marginTop: 12,
    },
    footText: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    status: { fontFamily: theme.font.bodyBold },
    note: {
      marginTop: 8,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
