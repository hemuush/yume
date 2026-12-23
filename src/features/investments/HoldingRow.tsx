import { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { ScaleButton } from '@/components/ScaleButton';
import { useStacked } from '@/hooks/useStacked';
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
        size={16}
        color={tone?.onTile ?? theme.colors.link}
      />
    </View>
  );
}

/** The widest a row's share mark gets, for the biggest holding. */
const SHARE = 44;

/**
 * One holding in a list: its name, its share of the whole as a mark in its own colour (and how old its value is, once
 * that needs a look), what it is worth and its return.
 */
export const HoldingRow = memo(function HoldingRow({
  holding,
  tone,
  share,
  biggest = 1,
  masked,
  onOpen,
  divider,
}: {
  holding: Holding;
  tone?: HoldingTone;
  /** Its part of everything, 0 to 1; without it (another currency) the row names its kind. */
  share?: number;
  /** The biggest holding's part, which the marks are measured against. */
  biggest?: number;
  masked: boolean;
  /** One function for every row (it is handed the holding), so a row is drawn again only when its own holding changes. */
  onOpen: (holding: Holding) => void;
  divider: boolean;
}) {
  const stacked = useStacked('late');
  const age =
    holding.ageDays == null
      ? 'No value yet'
      : holding.due
        ? ageLabel(holding.ageDays)
        : share == null
          ? holding.kind
            ? INVESTMENT_KIND_LABEL[holding.kind]
            : ageLabel(holding.ageDays)
          : null;
  const pct = holding.returnPct;
  const up = pct != null && Math.round(pct * 10);
  const worth = `${holding.estimate ? '≈' : ''}${formatMaskableMoney(holding.valueMinor, { currency: holding.account.currency, masked })}`;
  const part = share == null ? null : `${share > 0 && share < 0.01 ? 'Under 1' : Math.round(share * 100)}%`;
  const back = pct == null ? null : masked ? '••%' : formatReturnPct(pct);
  return (
    <ScaleButton
      onPress={() => onOpen(holding)}
      accessibilityRole="button"
      accessibilityLabel={[
        holding.name,
        worth,
        part && `${part} of everything`,
        age,
        back && `return ${back}`,
      ]
        .filter(Boolean)
        .join(', ')}
      style={[styles.row, divider && styles.divider]}
    >
      <HoldingTile holding={holding} tone={tone} />
      <View style={[styles.line, stacked && styles.lineStacked]}>
        <View style={[styles.copy, stacked && styles.copyStacked]}>
          <Text style={styles.name} numberOfLines={stacked ? undefined : 1}>
            {holding.name}
          </Text>
          <View style={styles.under}>
            {share != null && (
              <>
                <View
                  style={[
                    styles.share,
                    { width: Math.max(4, (share / biggest) * SHARE), backgroundColor: tone?.fill },
                  ]}
                />
                <Text style={styles.sub}>{part}</Text>
              </>
            )}
            {age && <Text style={[styles.sub, holding.due && styles.due]}>{age}</Text>}
          </View>
        </View>
        <View style={[styles.figure, stacked && styles.figureStacked]}>
          <Text style={styles.value}>{worth}</Text>
          {back && (
            <Text style={[styles.pct, !masked && !!up && (up > 0 ? styles.up : styles.down)]}>{back}</Text>
          )}
        </View>
      </View>
    </ScaleButton>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    tile: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.selected,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 54,
      paddingVertical: 6,
      paddingHorizontal: 12,
    },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.divider },
    line: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
    lineStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 4 },
    copy: { flex: 1, minWidth: 0, gap: 1 },
    copyStacked: { flex: 0 },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 18,
      color: theme.colors.textPrimary,
    },
    under: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
    share: { height: 5, borderRadius: 3 },
    sub: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: theme.colors.home.secondaryText,
      fontVariant: ['tabular-nums'],
    },
    due: { color: theme.colors.warnInk },
    figure: { flexShrink: 0, alignItems: 'flex-end', gap: 1 },
    figureStacked: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 8 },
    value: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 18,
      textAlign: 'right',
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    pct: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      lineHeight: 16,
      textAlign: 'right',
      color: theme.colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    up: { color: theme.colors.incomeText },
    down: { color: theme.colors.expenseText },
  })
);
