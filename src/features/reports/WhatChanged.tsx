import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { CategoryIcon } from '@/components/CategoryIcon';
import { SegmentedControl } from '@/components/SegmentedControl';
import { useStacked } from '@/hooks/useStacked';
import { useAccent } from '@/theme/AccentContext';
import { usePrivacy } from '@/theme/PrivacyContext';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { withPressedTint } from '@/lib/pressed';
import { formatMaskableMoney, formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import type { PeriodComparison } from '@/db/reports';
import type { Category } from '@/types';
import { categoryChanges, filterSpend, type CategoryChange, type SpendFilter } from './whatChanged';
import { SpendFilterChips } from './SpendFilterChips';
import type { ComparisonBasis } from './useReportsData';
import { styles as shared } from './reports.styles';

/** How many categories are named; the rest share one line. */
const SHOWN = 4;

const signed = (minor: number) =>
  (minor > 0 ? '+' : minor < 0 ? '−' : '') + formatMoneyDisplay(Math.abs(minor));

/** A bar out from the middle: to the right for more spent, to the left for less. */
function Swing({ diff, max }: { diff: number; max: number }) {
  const width = `${Math.max(3, Math.min(50, (Math.abs(diff) / max) * 50))}%` as const;
  return (
    <View style={s.swing}>
      <View style={s.axis} />
      <View
        style={[
          s.swingBar,
          diff > 0
            ? { left: '50%', width, backgroundColor: theme.colors.expenseText }
            : { right: '50%', width, backgroundColor: theme.colors.incomeText },
        ]}
      />
    </View>
  );
}

/** Where the difference from the period before went, category by category, adding up to the total at the top. */
export function WhatChanged({
  current,
  previous,
  comparedTo,
  inProgress,
  basis,
  onBasis,
  wholeLabel,
  filter,
  onFilter,
  catById,
  onPick,
}: {
  current: PeriodComparison['current'];
  previous: PeriodComparison['previous'];
  comparedTo: string;
  inProgress: boolean;
  basis: ComparisonBasis;
  onBasis: (basis: ComparisonBasis) => void;
  /** "Whole month", "Whole year": what the other choice is called. */
  wholeLabel: string;
  filter: SpendFilter;
  onFilter: (filter: SpendFilter) => void;
  catById: Map<string, Category>;
  /** A category still spending this period opens its breakdown; one that stopped opens its page. */
  onPick: (change: CategoryChange) => void;
}) {
  const { accent } = useAccent();
  const stacked = useStacked();
  const { hideAmounts } = usePrivacy();
  const changes = useMemo(
    () => filterSpend(categoryChanges(current.categoryBreakdown, previous.categoryBreakdown), filter),
    [current, previous, filter]
  );
  const moved = changes.filter((c) => c.diffMinor !== 0);
  // All spending is read from the totals, so the headline agrees with the chart below it.
  const total =
    filter === 'all'
      ? roundedMinor(current.expenseMinor) - roundedMinor(previous.expenseMinor)
      : changes.reduce((sum, c) => sum + c.diffMinor, 0);
  const shown = moved.slice(0, SHOWN);
  const rest = moved.slice(SHOWN);
  const restDiff = rest.reduce((sum, c) => sum + c.diffMinor, 0);
  const max = Math.max(1, ...shown.map((c) => Math.abs(c.diffMinor)));
  const headline =
    total === 0
      ? `The same spending as ${comparedTo}`
      : `${formatMoneyDisplay(Math.abs(total))} ${total > 0 ? 'more' : 'less'} than ${comparedTo}`;

  return (
    <View style={s.block}>
      <View style={[shared.storyHead, s.head]}>
        <Text style={[shared.blockTitle, s.title]} accessibilityRole="header">
          What changed
        </Text>
        {inProgress && (
          <View style={s.basis}>
            <SegmentedControl<ComparisonBasis>
              options={[
                { label: 'Same days', value: 'same' },
                { label: wholeLabel, value: 'whole' },
              ]}
              value={basis}
              onChange={onBasis}
              compact
            />
          </View>
        )}
      </View>
      <View style={s.card}>
        <View style={s.top}>
          <Text style={s.headline}>{headline}</Text>
          <SpendFilterChips value={filter} onChange={onFilter} />
        </View>
        {moved.length === 0 && <Text style={s.none}>No category changed.</Text>}
        {shown.map((c) => {
          const masked = hideAmounts && !!c.isSensitive;
          return (
            <Pressable
              key={c.categoryId}
              onPress={() => onPick(c)}
              style={withPressedTint(accent, s.row)}
              accessibilityRole="button"
              accessibilityLabel={`${c.name}, ${formatMaskableMoney(Math.abs(c.diffMinor), { masked })} ${c.diffMinor > 0 ? 'more' : 'less'}. Open`}
            >
              <CategoryIcon
                name={catById.get(c.categoryId)?.icon ?? 'tag'}
                color={c.color}
                size={15}
                square={32}
                round
              />
              <View style={s.mid}>
                <Text style={s.name} numberOfLines={2}>
                  {c.name}
                </Text>
                <Text style={s.sub}>
                  <Amount minor={c.nowMinor} sensitive={c.isSensitive} />
                  {c.beforeMinor === 0 ? ' · new' : ''}
                </Text>
              </View>
              {!stacked && <Swing diff={c.diffMinor} max={max} />}
              <Text style={[s.diff, c.diffMinor > 0 ? s.more : s.less]}>{signed(c.diffMinor)}</Text>
            </Pressable>
          );
        })}
        {rest.length > 0 && (
          <View style={s.row} accessible>
            <Text style={[s.sub, s.mid]}>{`${rest.length} more`}</Text>
            <Text style={[s.diff, restDiff > 0 ? s.more : restDiff < 0 && s.less]}>{signed(restDiff)}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    block: { marginTop: 4 },
    head: { gap: 8, marginBottom: 6 },
    title: { marginBottom: 0 },
    basis: { minWidth: 184, flexShrink: 1 },
    card: {
      backgroundColor: theme.colors.home.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      overflow: 'hidden',
      ...theme.shadow.card,
    },
    top: { padding: 14, paddingBottom: 8, gap: 8 },
    headline: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.textPrimary },
    none: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textMuted,
      paddingHorizontal: 14,
      paddingBottom: 14,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 48,
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.divider,
    },
    mid: { flex: 1, minWidth: 0 },
    name: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    sub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    swing: { width: 76, height: 18, justifyContent: 'center' },
    axis: {
      position: 'absolute',
      left: '50%',
      top: 0,
      bottom: 0,
      width: 1,
      backgroundColor: theme.colors.borderSoft,
    },
    swingBar: { position: 'absolute', height: 10, borderRadius: 3 },
    diff: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      minWidth: 62,
      textAlign: 'right',
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    more: { color: theme.colors.expenseText },
    less: { color: theme.colors.incomeText },
  })
);
