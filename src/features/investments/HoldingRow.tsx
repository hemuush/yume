import { memo } from 'react';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GLYPH } from '@/components/rowMetrics';
import { PlanMoneyRow, planRowText } from '@/features/plan/PlanMoneyRow';
import { theme } from '@/constants/theme';
import { formatMaskableMoney } from '@/lib/money';
import { sharePct } from '@/lib/format';
import { dayMonthYear } from '@/lib/dateLabels';
import { ageLabel, estimatedValue, INVESTMENT_KIND_LABEL } from '@/lib/investment';
import type { Holding } from '@/lib/portfolio';
import type { Account } from '@/types';
import { GainBadge } from './GainPill';

const KIND_ICON: Record<
  NonNullable<Holding['kind']>,
  'bar-chart-2' | 'trending-up' | 'hexagon' | 'briefcase' | 'shield'
> = {
  mutual_fund: 'bar-chart-2',
  stocks: 'trending-up',
  gold: 'hexagon',
  fixed_deposit: 'briefcase',
  ppf_epf: 'shield',
  other: 'briefcase',
};

/**
 * One holding in a list: its name, kind and how old its value is, the estimate and maturity for a deposit,
 * the value and the gain. Opens the holding's sheet.
 */
export const HoldingRow = memo(function HoldingRow({
  holding,
  today,
  masked,
  onOpen,
  divider,
  share,
}: {
  holding: Holding;
  today: string;
  masked: boolean;
  /** One function for every row (it is handed the account), so a row is drawn again only when its own holding changes. */
  onOpen: (account: Account) => void;
  divider: boolean;
  /** This holding’s part of the total (0–1); left out with one holding or with amounts hidden. */
  share?: number;
}) {
  const cur = holding.account.currency;
  const estimate = estimatedValue(holding.account, today);
  const maturity = holding.account.investment?.maturityDate;
  const sub = [
    // The share says more than the kind, which the icon already shows.
    share !== undefined
      ? `${sharePct(share)} of total`
      : holding.kind
        ? INVESTMENT_KIND_LABEL[holding.kind]
        : null,
    holding.ageDays == null ? 'No value yet' : ageLabel(holding.ageDays),
    estimate
      ? `≈ ${formatMaskableMoney(estimate.valueMinor, { currency: cur, masked })} at ${estimate.rateBp / 100}%`
      : null,
    maturity ? `${maturity <= today ? 'Matured' : 'Matures'} ${dayMonthYear(maturity)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <PlanMoneyRow
      icon={
        <IconBadge tone="good">
          <Feather name={KIND_ICON[holding.kind ?? 'other']} size={ROW_GLYPH} color={badgeInk('good')} />
        </IconBadge>
      }
      title={holding.name}
      subtitle={<Text style={[planRowText.subtitle, holding.stale && planRowText.warn]}>{sub}</Text>}
      value={
        <Text style={planRowText.value}>
          {formatMaskableMoney(holding.valueMinor, { currency: cur, masked })}
        </Text>
      }
      note={
        holding.gainMinor != null ? (
          <GainBadge gainMinor={holding.gainMinor} investedMinor={holding.investedMinor} currency={cur} />
        ) : undefined
      }
      progress={
        share !== undefined ? { pct: share * 100, animKey: `holding-share:${holding.id}` } : undefined
      }
      trailing={<Feather name="chevron-right" size={15} color={theme.colors.textMuted} />}
      onPress={() => onOpen(holding.account)}
      divider={divider}
    />
  );
});
