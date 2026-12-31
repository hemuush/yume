import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { FigureBlock, figureStyle } from '@/features/shared/FigureBlock';
import { FigureFacts } from '@/features/shared/FigureFacts';
import { ProgressRule } from '@/features/shared/ProgressRule';
import { FIGURE_SUB } from '@/constants/textStyles';
import { formatMoney, formatMaskableMoney } from '@/lib/money';
import { plural } from '@/lib/plural';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useStacked } from '@/hooks/useStacked';
import type { GoalsTotals } from './goalPlan';
import { themedStyles } from '@/theme/themedStyles';

/**
 * What Savings goals leads with: the total saved across active goals and the share of their targets, one line of
 * progress, then Target, Still to save and the monthly amount that keeps them on pace as three facts. With savings
 * amounts hidden, the figure is masked and the share, line and facts are withheld, as on each goal row.
 */
export function GoalsHero({ totals }: { totals: GoalsTotals }) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const goals = plural(totals.goalCount, 'goal');
  const percent = Math.max(0, Math.min(100, totals.percent));
  const left = Math.max(0, totals.targetMinor - totals.savedMinor);
  return (
    <FigureBlock
      label="Saved toward goals"
      figure={
        hideAmounts ? (
          formatMaskableMoney(totals.savedMinor, { masked: true })
        ) : (
          <CountUpAmount
            minor={totals.savedMinor}
            style={figureStyle}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          />
        )
      }
      sub={
        <Text style={styles.sub}>
          {hideAmounts
            ? goals
            : `${left > 0 ? Math.min(99, Math.round(percent)) : Math.round(percent)}% saved`}
        </Text>
      }
    >
      {!hideAmounts && (
        <View>
          <ProgressRule animKey="goals-hero" pct={percent} style={styles.progress} />
          <FigureFacts
            facts={[
              { label: 'Target', value: formatMoney(totals.targetMinor) },
              { label: 'Still to save', value: formatMoney(left) },
              {
                label: `A month · ${goals}`,
                value: totals.perMonthMinor > 0 ? formatMoney(totals.perMonthMinor) : '—',
              },
            ]}
          />
        </View>
      )}
    </FigureBlock>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    sub: { ...FIGURE_SUB, fontVariant: ['tabular-nums'] },
    progress: { marginTop: 24, marginHorizontal: 24 },
  })
);
