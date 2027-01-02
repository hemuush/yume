import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { SplitFigure } from '@/features/shared/SplitFigure';

/**
 * What Friends & Family leads with: the two sides on the left with how many people each covers, and on the right what
 * the open balances come to, said in plain words.
 */
export function PeopleNet({
  netMinor,
  owedToYouMinor,
  youOweMinor,
  owedCount,
  oweCount,
}: {
  netMinor: number;
  owedToYouMinor: number;
  youOweMinor: number;
  owedCount: number;
  oweCount: number;
}) {
  const count = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
  const label =
    netMinor > 0 ? 'Overall, you get back' : netMinor < 0 ? 'Overall, you owe' : 'Overall, you are even';
  const figure = formatMoney(Math.abs(netMinor));
  return (
    <SplitFigure
      accessible
      accessibilityLabel={`${label}, ${figure}. Owed to you ${formatMoney(owedToYouMinor)} by ${count(owedCount)}. You owe ${formatMoney(youOweMinor)} to ${count(oweCount)}.`}
      side={[
        {
          label: 'Owed to you',
          value: formatMoney(owedToYouMinor),
          color: theme.colors.incomeText,
          sub: `from ${count(owedCount)}`,
        },
        {
          label: 'You owe',
          value: formatMoney(youOweMinor),
          color: theme.colors.expenseText,
          sub: `to ${count(oweCount)}`,
          due: youOweMinor > 0,
        },
      ]}
      label={label}
      figure={figure}
    />
  );
}
