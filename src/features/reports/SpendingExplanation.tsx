import { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { Text } from '@/components/Text';
import { DateRange } from '@/types';
import { getSpendingExplanation } from '@/db/spendingExplanation';
import { formatMoney, formatMoneyDisplay } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { allocateRoundedMinor } from '@/lib/round';
import { errorMessage } from '@/lib/errorMessage';
import { dayMonth, dayMonthYear } from '@/lib/dateLabels';
import { noBreak } from '@/lib/keepTogether';
import { router } from 'expo-router';
import { InsightRow, InsightDisclosure, insight } from '@/components/InsightCard';
import { themedStyles } from '@/theme/themedStyles';
import { flatSection } from '@/components/screenStyles';

/** "1 Oct – 23 Oct vs 1 Sep – 23 Sep"; years are added only when the two periods are not in the same one. */
function comparedLabel(ranges: { current: DateRange; previous: DateRange }): string {
  const years = new Set(
    [ranges.current.start, ranges.current.end, ranges.previous.start, ranges.previous.end].map((d) =>
      d.slice(0, 4)
    )
  );
  const label = years.size === 1 ? dayMonth : dayMonthYear;
  const range = (r: DateRange) => noBreak(`${label(r.start)} – ${label(r.end)}`);
  return `${range(ranges.current)} vs ${range(ranges.previous)}`;
}

export function SpendingExplanation({
  categoryId,
  current,
  previous,
  onBeforeEntry,
}: {
  categoryId: string;
  current: DateRange;
  previous: DateRange;
  onBeforeEntry?: () => void;
}) {
  const [loadedResult, setResult] = useState<{
      data: Awaited<ReturnType<typeof getSpendingExplanation>>;
      private: boolean;
    } | null>(null),
    [error, setError] = useState<string | null>(null);
  const { hideAmounts } = usePrivacy();
  const result = loadedResult?.private === hideAmounts ? loadedResult.data : null;
  const currentStart = current.start,
    currentEnd = current.end,
    previousStart = previous.start,
    previousEnd = previous.end;
  useEffect(() => {
    let live = true;
    setResult(null);
    setError(null);
    getSpendingExplanation(
      categoryId,
      { start: currentStart, end: currentEnd },
      { start: previousStart, end: previousEnd },
      hideAmounts
    )
      .then((r) => {
        if (live) setResult({ data: r, private: hideAmounts });
      })
      .catch((e) => {
        if (live) setError(errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [categoryId, currentStart, currentEnd, previousStart, previousEnd, hideAmounts]);
  const money = (minor: number) => formatMoney(minor);
  const effects = result
    ? allocateRoundedMinor([result.frequencyMinor, result.sizeMinor, result.refundsMinor], result.deltaMinor)
    : [0, 0, 0];
  const hasActivity =
    !!result &&
    (result.current.count > 0 ||
      result.previous.count > 0 ||
      result.current.refundMinor > 0 ||
      result.previous.refundMinor > 0);
  return (
    <View style={styles.section}>
      <Text style={styles.heading}>What changed?</Text>
      {!result || !hasActivity ? (
        <Text style={insight.caption}>Compared over matching days</Text>
      ) : (
        <Text style={insight.caption}>
          {comparedLabel(result.ranges)} · {result.ranges.days} days each
        </Text>
      )}
      {error ? (
        <Text style={insight.caption}>{error}</Text>
      ) : !result ? (
        <Text style={insight.caption}>Comparing matching days…</Text>
      ) : (
        <>
          {!hasActivity || result.deltaMinor === 0 ? (
            <Text style={styles.change}>{!hasActivity ? 'No spending to compare' : 'No net change'}</Text>
          ) : (
            <Text style={styles.change}>
              {money(Math.abs(result.deltaMinor))}{' '}
              <Text style={styles.changeWords}>{result.deltaMinor > 0 ? 'more' : 'less'} spending</Text>
            </Text>
          )}
          {!hasActivity && (
            <Text style={insight.caption}>No purchases or refunds in these matching days.</Text>
          )}
          {hasActivity && result.newCategory && (
            <Text style={insight.caption}>
              No purchases in the comparison period; there is no earlier average to compare.
            </Text>
          )}
          {hasActivity && (
            <>
              <EffectRow
                label="Purchase frequency"
                value={effects[0]}
                detail={`${result.previous.count} → ${result.current.count} ${result.current.count === 1 ? 'purchase' : 'purchases'}`}
              />
              <EffectRow
                label="Purchase size"
                value={effects[1]}
                detail={`Average ${money(result.previousAverage)} → ${money(result.currentAverage)}`}
              />
              {effects[2] !== 0 && <EffectRow label="Refund changes" value={effects[2]} />}
            </>
          )}
          {hasActivity && (
            <Text style={[insight.caption, styles.footnote]}>
              These add up to the change. This describes recorded entries, not why you spent.
            </Text>
          )}
          {result.largest.length > 0 && (
            <>
              <InsightDisclosure title="Largest contributing entries">
                {result.largest.map((r) => (
                  <InsightRow
                    key={r.id}
                    label={r.note || 'Expense'}
                    detail={dayMonthYear(r.date)}
                    value={money(r.amount_minor)}
                    onPress={() => {
                      onBeforeEntry?.();
                      router.push(`/transactions?entry=${r.id}`);
                    }}
                  />
                ))}
              </InsightDisclosure>
            </>
          )}
        </>
      )}
    </View>
  );
}

/** More spending reads as a cost (red, +), less as a saving (green); zero stays plain. */
function EffectRow({ label, value, detail }: { label: string; value: number; detail?: string }) {
  return (
    <View style={styles.effect}>
      <View style={styles.copy}>
        <Text style={styles.label}>{label}</Text>
        {detail && <Text style={insight.caption}>{detail}</Text>}
      </View>
      <Text style={[styles.amount, value > 0 && styles.more, value < 0 && styles.less]}>
        {value > 0 ? '+' : ''}
        {formatMoneyDisplay(value)}
      </Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    section: { ...flatSection(), gap: 4, paddingHorizontal: 14, paddingVertical: 12, marginTop: 8 },
    heading: { fontFamily: theme.font.roundedBold, fontSize: 15, color: theme.colors.textPrimary },
    change: {
      fontFamily: theme.font.body,
      fontSize: 22,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
      marginVertical: 2,
    },
    changeWords: { fontFamily: theme.font.body, fontSize: 15, color: theme.colors.textSecondary },
    footnote: { marginTop: 4 },
    effect: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingVertical: 4 },
    copy: { flexGrow: 1, flexBasis: 180, minWidth: 0, gap: 2 },
    label: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    more: { color: theme.colors.expenseText },
    less: { color: theme.colors.incomeText },
    amount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
  })
);
