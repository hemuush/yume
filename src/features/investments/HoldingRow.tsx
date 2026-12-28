import { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { PlanMoneyRow, planRowText } from '@/features/plan/PlanMoneyRow';
import { theme } from '@/constants/theme';
import { formatMaskableMoney } from '@/lib/money';
import { sharePct } from '@/lib/format';
import { dayMonthYear } from '@/lib/dateLabels';
import { ageLabel, estimatedValue, INVESTMENT_KIND_LABEL } from '@/lib/investment';
import type { Holding } from '@/lib/portfolio';
import type { Account } from '@/types';
import { GainBadge } from './GainPill';
import { themedStyles } from '@/theme/themedStyles';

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
  /** This holding’s part of the total (0–1) and its colour; left out with one holding or with amounts hidden. */
  share?: { fraction: number; color: string };
}) {
  const cur = holding.account.currency;
  const estimate = estimatedValue(holding.account, today);
  const maturity = holding.account.investment?.maturityDate;
  const sub = [
    // The share says more than the kind, which the icon already shows.
    share
      ? `${sharePct(share.fraction)} of total`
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
        <View style={styles.disc}>
          <Feather name={KIND_ICON[holding.kind ?? 'other']} size={17} color={theme.colors.link} />
        </View>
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
          <GainBadge
            gainMinor={holding.gainMinor}
            investedMinor={holding.investedMinor}
            currency={cur}
            moneyOnly
          />
        ) : undefined
      }
      progress={
        share
          ? { pct: share.fraction * 100, color: share.color, animKey: `holding-share:${holding.id}` }
          : undefined
      }
      onPress={() => onOpen(holding.account)}
      divider={divider}
    />
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    disc: {
      width: 40,
      height: 40,
      borderRadius: theme.radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.selected,
    },
  })
);
