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
import { ROW_GAP, ROW_TEXT } from '@/components/rowMetrics';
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
      <View style={[s.swingBar, diff > 0 ? [s.swingMore, { width }] : [s.swingLess, { width }]]} />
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
          <View style={[s.basis, stacked && s.basisStacked]}>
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
      <View>
        <View style={s.top}>
          <Text style={s.headline}>{headline}</Text>
          <SpendFilterChips value={filter} onChange={onFilter} />
        </View>
        {moved.length === 0 && <Text style={s.none}>No category changed.</Text>}
        {shown.length > 0 && (
          <View style={shared.tile}>
            {shown.map((c, i) => {
              const masked = hideAmounts && !!c.isSensitive;
              return (
                <Pressable
                  key={c.categoryId}
                  onPress={() => onPick(c)}
                  style={withPressedTint(accent, s.row)}
                  accessibilityRole="button"
                  accessibilityLabel={`${c.name}, ${formatMaskableMoney(Math.abs(c.diffMinor), { masked })} ${c.diffMinor > 0 ? 'more' : 'less'}. Open`}
                >
                  {i > 0 && <View style={shared.rowRule} />}
                  <CategoryIcon name={catById.get(c.categoryId)?.icon ?? 'tag'} color={c.color} />
                  <View style={s.mid}>
                    <View style={s.line}>
                      <Text style={[s.name, s.mid]} numberOfLines={2}>
                        {c.name}
                      </Text>
                      <Text style={[s.diff, c.diffMinor > 0 ? s.more : s.less]}>{signed(c.diffMinor)}</Text>
                    </View>
                    <View style={s.line}>
                      <Text style={[s.sub, s.mid]}>
                        <Amount minor={c.nowMinor} sensitive={c.isSensitive} />
                        {c.beforeMinor === 0 ? ' · new' : ''}
                      </Text>
                      {!stacked && <Swing diff={c.diffMinor} max={max} />}
                    </View>
                  </View>
                </Pressable>
              );
            })}
            {rest.length > 0 && (
              <View style={[s.row, s.rest]} accessible>
                <View style={shared.rowRule} />
                <Text style={[s.sub, s.mid]}>{`${rest.length} more`}</Text>
                <Text style={[s.diff, restDiff > 0 ? s.more : restDiff < 0 && s.less]}>
                  {signed(restDiff)}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    block: { marginTop: 16 },
    head: { gap: 8, marginBottom: 6 },
    title: { marginBottom: 0 },
    // As wide as both choices need; on a line of its own with larger text, where it takes the whole of it.
    basis: { minWidth: 200, flexShrink: 1 },
    basisStacked: { flexBasis: '100%' },
    top: { gap: 10, paddingTop: 2, marginBottom: 10 },
    headline: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textSecondary,
    },
    none: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textMuted,
      textAlign: 'center',
      paddingBottom: 12,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 52,
      paddingVertical: theme.space.row,
    },
    // No icon of its own, so its words start under the names.
    rest: { paddingLeft: ROW_TEXT },
    mid: { flex: 1, minWidth: 0 },
    line: { flexDirection: 'row', alignItems: 'center', columnGap: 10 },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    sub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    // Under the amount it draws: to the right of the middle is more, to the left less.
    swing: { width: 96, height: 16, justifyContent: 'center' },
    axis: {
      position: 'absolute',
      left: '50%',
      top: 0,
      bottom: 0,
      width: 1,
      backgroundColor: theme.colors.borderSoft,
    },
    swingBar: { position: 'absolute', height: 8 },
    swingMore: {
      left: '50%',
      borderTopRightRadius: 4,
      borderBottomRightRadius: 4,
      backgroundColor: theme.colors.expenseText,
    },
    swingLess: {
      right: '50%',
      borderTopLeftRadius: 4,
      borderBottomLeftRadius: 4,
      backgroundColor: theme.colors.incomeText,
    },
    diff: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      minWidth: 72,
      textAlign: 'right',
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    more: { color: theme.colors.expenseText },
    less: { color: theme.colors.incomeText },
  })
);
