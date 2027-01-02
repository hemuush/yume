import { StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { ProgressRule } from '@/features/shared/ProgressRule';
import { SplitFigure, splitFigureStyle, useBesideFacts } from '@/features/shared/SplitFigure';
import { FIGURE_SUB } from '@/constants/textStyles';
import { formatMoney, formatMaskableMoney } from '@/lib/money';
import { plural } from '@/lib/plural';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useStacked } from '@/hooks/useStacked';
import type { GoalsTotals } from './goalPlan';
import { themedStyles } from '@/theme/themedStyles';

/**
 * What Savings goals leads with: the target and what is still to save on the left, the total saved across active goals
 * on the right with its share and the monthly amount that keeps them on pace, and one line of progress under both.
 * With savings amounts hidden, the figure is masked and the share, line and facts are withheld, as on each goal row.
 */
export function GoalsHero({ totals }: { totals: GoalsTotals }) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const beside = useBesideFacts(!hideAmounts);
  const goals = plural(totals.goalCount, 'goal');
  const percent = Math.max(0, Math.min(100, totals.percent));
  const left = Math.max(0, totals.targetMinor - totals.savedMinor);
  const perMonth = totals.perMonthMinor > 0 ? formatMoney(totals.perMonthMinor) : '—';
  return (
    <SplitFigure
      side={
        hideAmounts
          ? []
          : [
              { label: 'Target', value: formatMoney(totals.targetMinor) },
              { label: 'Still to save', value: formatMoney(left) },
            ]
      }
      label="Saved toward goals"
      figure={
        hideAmounts ? (
          formatMaskableMoney(totals.savedMinor, { masked: true })
        ) : (
          <CountUpAmount
            minor={totals.savedMinor}
            style={[splitFigureStyle.figure, beside]}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          />
        )
      }
      sub={
        hideAmounts ? (
          <Text style={[styles.sub, beside]}>{goals}</Text>
        ) : (
          <>
            <Text style={[styles.sub, beside]}>
              {`${left > 0 ? Math.min(99, Math.round(percent)) : Math.round(percent)}% saved`}
            </Text>
            <Text style={[styles.sub, beside]}>{`${perMonth} a month · ${goals}`}</Text>
          </>
        )
      }
    >
      {!hideAmounts && (
        <ProgressRule animKey="goals-hero" size="figure" pct={percent} style={styles.progress} />
      )}
    </SplitFigure>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    sub: { ...FIGURE_SUB, fontVariant: ['tabular-nums'] },
    progress: { marginTop: 12 },
  })
);
