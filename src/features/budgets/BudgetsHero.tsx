import { StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { FIGURE_SUB } from '@/constants/textStyles';
import { ProgressRule } from '@/features/shared/ProgressRule';
import { SplitFigure, useBesideFacts } from '@/features/shared/SplitFigure';
import { formatMoney, formatMoneyExact } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { stateBar, stateColor, type BudgetRowState } from './budgetRowState';
import type { BudgetsHeroFigures } from './budgetsOverview';

/**
 * What Budgets leads with: the limits and what was spent on the left, what is left (or over) on the right with what a
 * day allows and how the month is doing, then one line of what is used with a mark where an even spend would be today.
 */
export function BudgetsHero({ figures: h }: { figures: BudgetsHeroFigures }) {
  const beside = useBesideFacts(true);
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
  const figure = formatMoneyExact(over ? h.overMinor : h.leftMinor);
  // Nothing is left to spread once over; on the last day there are no days to spread it over.
  const perDay = h.perDayMinor != null ? formatMoney(h.perDayMinor) : h.leftMinor <= 0 ? formatMoney(0) : '—';
  const allowance = h.perDayMinor != null ? ` ${perDay} a day, ${daysLeft}.` : '';
  const spoken = `${over ? 'Over' : 'Left'} this month, ${figure}. ${formatMoneyExact(h.spentMinor)} spent of ${formatMoneyExact(h.limitMinor)}. An even month would be at ${formatMoney(evenPaceMinor)} by today.${allowance} ${status}.`;
  return (
    <SplitFigure
      side={[
        { label: 'Budget', value: formatMoneyExact(h.limitMinor) },
        { label: 'Spent', value: formatMoneyExact(h.spentMinor) },
      ]}
      label={over ? 'Over this month' : 'Left this month'}
      figure={figure}
      tone={over ? 'bad' : 'ink'}
      accessible
      accessibilityLabel={spoken}
      sub={
        <>
          <Text style={[styles.sub, beside]}>{`${perDay} a day · ${daysLeft}`}</Text>
          <Text style={[styles.sub, styles.status, beside, tone !== 'ok' && { color: stateColor(tone) }]}>
            {status}
          </Text>
        </>
      }
    >
      <ProgressRule
        animKey="budgets-hero"
        size="figure"
        pct={usedPct}
        color={stateBar(over ? 'over' : 'ok')}
        today={h.expectedPct}
        style={styles.progress}
      />
      {!!h.nestedCount && <Text style={styles.note}>Subcategory limits count inside their parent’s.</Text>}
    </SplitFigure>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    sub: { ...FIGURE_SUB, fontVariant: ['tabular-nums'] },
    status: { fontFamily: theme.font.bodyBold },
    progress: { marginTop: 12 },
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
