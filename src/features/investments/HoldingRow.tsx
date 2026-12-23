import { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { PlanMoneyRow, planRowText } from '@/features/plan/PlanMoneyRow';
import { theme } from '@/constants/theme';
import { formatMaskableMoney } from '@/lib/money';
import { ageLabel, formatReturnPct, INVESTMENT_KIND_LABEL } from '@/lib/investment';
import type { Holding } from '@/lib/portfolio';
import { themedStyles } from '@/theme/themedStyles';
import { KIND_ICON, type HoldingTone } from './holdingTone';

/** A holding's picture on a tile of its own colour, the one its slice has. */
export function HoldingTile({ holding, tone }: { holding: Holding; tone?: HoldingTone }) {
  return (
    <View style={[styles.tile, tone && { backgroundColor: tone.tile }]}>
      <Feather
        name={KIND_ICON[holding.kind ?? 'other']}
        size={17}
        color={tone?.onTile ?? theme.colors.link}
      />
    </View>
  );
}

/**
 * One holding in a list: its name, its share of the whole (or how old its value is, once that needs a look), what it
 * is worth and its return.
 */
export const HoldingRow = memo(function HoldingRow({
  holding,
  tone,
  share,
  masked,
  onOpen,
  divider,
}: {
  holding: Holding;
  tone?: HoldingTone;
  /** Its part of everything, 0 to 1; without it (another currency) the row names its kind. */
  share?: number;
  masked: boolean;
  /** One function for every row (it is handed the holding), so a row is drawn again only when its own holding changes. */
  onOpen: (holding: Holding) => void;
  divider: boolean;
}) {
  const sub =
    holding.ageDays == null
      ? 'No value yet'
      : holding.due
        ? ageLabel(holding.ageDays)
        : share != null
          ? `${share > 0 && share < 0.01 ? 'Under 1' : Math.round(share * 100)}% of it all`
          : holding.kind
            ? INVESTMENT_KIND_LABEL[holding.kind]
            : ageLabel(holding.ageDays);
  const pct = holding.returnPct;
  const up = pct != null && Math.round(pct * 10);
  return (
    <PlanMoneyRow
      icon={<HoldingTile holding={holding} tone={tone} />}
      title={holding.name}
      subtitle={<Text style={[planRowText.subtitle, holding.due && planRowText.warn]}>{sub}</Text>}
      value={
        <Text style={planRowText.value}>
          {holding.estimate ? '≈' : ''}
          {formatMaskableMoney(holding.valueMinor, { currency: holding.account.currency, masked })}
        </Text>
      }
      note={
        pct != null ? (
          <Text
            style={[
              planRowText.note,
              styles.pct,
              !masked && !!up && (up > 0 ? planRowText.good : planRowText.bad),
            ]}
          >
            {masked ? '••%' : formatReturnPct(pct)}
          </Text>
        ) : undefined
      }
      onPress={() => onOpen(holding)}
      divider={divider}
    />
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    tile: {
      width: 40,
      height: 40,
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.selected,
    },
    pct: { fontFamily: theme.font.bodyBold, fontSize: 13, fontVariant: ['tabular-nums'] },
  })
);
