import { StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { FigureSkeleton } from '@/components/FigureSkeleton';
import { FIGURE_SUB } from '@/constants/textStyles';
import { FigureBlock, figureStyle } from '@/features/shared/FigureBlock';
import { SplitFigure, splitFigureStyle, useBesideFacts, type SideFact } from '@/features/shared/SplitFigure';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { percentText } from '@/lib/savingsGoalProgress';
import { payoffMonthShort } from '@/lib/loanPayoff';
import type { LoanTotals } from './loanTotals';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

/**
 * What Loans leads with: the EMIs a month, the interest still to pay and anything owed to you on the left; what you
 * owe on the right with the debt-free month and how much is repaid. Paid off, or only lending, it says so instead.
 * Paying is on each loan's own row.
 */
export function LoansHero({ totals, loading }: { totals: LoanTotals; loading?: boolean }) {
  const stacked = useStacked();
  const beside = useBesideFacts(true);
  if (loading) return <FigureSkeleton split />;

  const owes = totals.youOweMinor > 0;
  const onlyLent = !owes && totals.owedToYouMinor > 0;
  const allClear = !owes && !onlyLent;
  const facts: SideFact[] = owes
    ? [
        {
          label: 'EMIs a month',
          value: formatMoney(totals.emiPerMonthMinor),
          due: totals.emiPerMonthMinor > 0,
        },
        ...(totals.interestLeftMinor > 0
          ? [{ label: 'Interest to go', value: formatMoney(totals.interestLeftMinor) }]
          : []),
        ...(totals.owedToYouMinor > 0
          ? [
              {
                label: 'Owed to you',
                value: formatMoney(totals.owedToYouMinor),
                color: theme.colors.incomeText,
              },
            ]
          : []),
      ]
    : onlyLent
      ? [
          {
            label: totals.activeCount === 1 ? 'Active loan' : 'Active loans',
            value: String(totals.activeCount),
          },
        ]
      : [];

  if (allClear)
    return (
      <FigureBlock
        label="Debt-free"
        figure={
          <Text style={[figureStyle, styles.clear]} numberOfLines={1} adjustsFontSizeToFit>
            Everything is paid off
          </Text>
        }
        sub={`${totals.closedCount} ${totals.closedCount === 1 ? 'loan' : 'loans'} closed`}
      />
    );

  return (
    <SplitFigure
      side={facts}
      label={onlyLent ? 'Owed to you' : 'You owe'}
      figure={
        <CountUpAmount
          minor={onlyLent ? totals.owedToYouMinor : totals.youOweMinor}
          style={[splitFigureStyle.figure, beside, onlyLent && { color: theme.colors.incomeText }]}
          numberOfLines={stacked ? undefined : 1}
          adjustsFontSizeToFit={!stacked}
        />
      }
      sub={
        owes ? (
          <>
            {totals.debtFreeDate && (
              <Text style={[styles.sub, beside]}>{`Debt-free ${payoffMonthShort(totals.debtFreeDate)}`}</Text>
            )}
            <Text style={[styles.sub, beside]}>{`${percentText(totals.repaidFraction, 1)} repaid`}</Text>
          </>
        ) : undefined
      }
    >
      {owes && !totals.debtFreeDate && (
        <Text style={styles.note}>A complete payoff schedule isn’t available for every loan.</Text>
      )}
    </SplitFigure>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    sub: { ...FIGURE_SUB, fontVariant: ['tabular-nums'] },
    clear: { fontFamily: theme.font.body, fontSize: 34, lineHeight: 44, color: theme.colors.incomeText },
    note: {
      marginTop: 10,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
