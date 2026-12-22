import { reportColor } from '@/lib/categoryTone';
import { useStacked } from '@/hooks/useStacked';
import { SegmentedControl } from '@/components/SegmentedControl';
import { memo, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect, Path } from 'react-native-svg';
import Animated, { useAnimatedProps, withTiming } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { softTint } from '@/components/softTint';
import { theme } from '@/constants/theme';
import { styles as shared } from './reports.styles';
import { themedStyles } from '@/theme/themedStyles';
import { Text } from '@/components/Text';
import { ScaleButton } from '@/components/ScaleButton';
import { SolidFade } from '@/components/SolidFade';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import type { PeriodComparison } from '@/db/reports';
import { formatMoneyDisplay as money } from '@/lib/money';
import { moneyFlow, ribbons } from './flowModel';

const Ribbon = Animated.createAnimatedComponent(Path);
const Band = memo(function Band({
  path,
  selected,
  paint,
  select,
  branchKey,
}: {
  path: string;
  selected: boolean;
  paint: string;
  select: (key: string) => void;
  branchKey: string;
}) {
  const reduce = useReduceMotion();
  const animatedProps = useAnimatedProps(() => {
    const opacity = selected ? 1 : 0.68;
    return { opacity: reduce ? opacity : withTiming(opacity, { duration: 165 }) };
  });
  return <Ribbon onPress={() => select(branchKey)} d={path} fill={paint} animatedProps={animatedProps} />;
});

const charts = ['Pace', 'Calendar', 'Money flow'] as const;
export type OverviewChart = (typeof charts)[number];
export type FlowDestination = 'cats' | 'income' | 'allCategories';
export const MoneyFlow = memo(function MoneyFlow({
  current,
  previous,
  inProgress,
  byMonth,
  onJump,
  onOpen,
  calendar,
  preferredChart,
  onChart,
  timeline,
}: {
  current: PeriodComparison['current'];
  previous: PeriodComparison['previous'];
  inProgress: boolean;
  /** A year or a long range, which is not "the month". */
  byMonth: boolean;
  onJump: (target: FlowDestination) => void;
  onOpen: (id: string) => void;
  calendar?: ReactNode;
  preferredChart: OverviewChart;
  onChart: (chart: OverviewChart) => void;
  timeline?: ReactNode;
}) {
  const model = useMemo(() => moneyFlow(current, previous), [current, previous]);
  const { income, gap, refunds, total, branches, delta, driver } = model;
  const [picked, setPicked] = useState<string | null>(null);
  const [changedChart, setChangedChart] = useState(false);
  const { fontScale } = useWindowDimensions();
  const layout = useMemo(
    () => ribbons(branches, total, Math.ceil(46 * Math.max(1, fontScale))),
    [branches, total, fontScale]
  );
  const active =
    branches.find((b) => b.key === picked) ??
    (!inProgress ? driver : null) ??
    branches.find((b) => b.id) ??
    branches[0];
  const colors = theme.colors;
  const shades = branches.map((branch) =>
    branch.key === 'kept'
      ? colors.slice.saved
      : branch.color && /^#([a-f0-9]{3}|[a-f0-9]{6})$/i.test(branch.color)
        ? reportColor(branch.color)
        : colors.otherSlice
  );
  const accent = shades[branches.indexOf(active)] ?? colors.primary;
  const diff = active ? active.amount - active.prior : 0;
  const change = (n: number) => (n === 0 ? 'Unchanged' : money(Math.abs(n)) + (n > 0 ? ' more' : ' less'));
  const showDelta = !inProgress && active?.key !== 'unassigned' && active?.key !== 'rest';
  const cardCopy =
    active?.key === 'kept'
      ? 'Includes money moved to savings.'
      : active?.key === 'rest'
        ? 'Includes all smaller categories.'
        : active?.key === 'unassigned'
          ? 'Spending without a matching category.'
          : inProgress
            ? money(active?.prior ?? 0) + ' by the same day before.'
            : active &&
                diff !== 0 &&
                delta !== 0 &&
                diff / delta > 0 &&
                diff / delta <= 1 &&
                Math.round((diff / delta) * 100) > 0
              ? Math.round((diff / delta) * 100) +
                '% of the ' +
                (delta > 0 ? 'rise' : 'drop') +
                ' in spending.'
              : 'Previous period · ' + money(active?.prior ?? 0);
  const stacked = useStacked();
  const detailLink = active?.id ? 'View transactions' : 'View categories';
  const available = charts.filter((label) =>
    label === 'Pace' ? !!timeline : label === 'Calendar' ? !!calendar : total > 0
  );
  const chart = available.includes(preferredChart)
    ? preferredChart
    : timeline
      ? 'Pace'
      : total > 0
        ? 'Money flow'
        : 'Calendar';
  const detail = active && (
    <View>
      <View style={s.head}>
        <View style={[s.dot, { backgroundColor: accent }]} />
        <Text style={s.name}>{active.name}</Text>
        {showDelta && (
          <Text
            style={[
              s.bold,
              diff !== 0 && {
                color: diff > 0 === (active.key === 'kept') ? colors.incomeText : colors.expenseText,
              },
            ]}
          >
            {change(diff)}
          </Text>
        )}
      </View>
      <Text style={s.copy}>{cardCopy}</Text>
    </View>
  );
  return (
    <View>
      {available.length > 0 && (
        <Text style={shared.blockTitle} accessibilityRole="header">
          {byMonth ? 'Through the period' : 'Through the month'}
        </Text>
      )}
      {available.length > 1 && (
        <SegmentedControl<OverviewChart>
          ledgerStyle
          options={available.map((label) => ({ label, value: label }))}
          value={chart}
          onChange={(label) => {
            setChangedChart(true);
            onChart(label);
          }}
        />
      )}
      <SolidFade key={chart} play={changedChart} style={s.body}>
        {chart === 'Calendar' ? (
          calendar
        ) : chart === 'Pace' ? (
          <View style={s.plot}>{timeline}</View>
        ) : (
          total > 0 &&
          active && (
            <>
              <View style={s.diagram}>
                <View
                  style={{ flex: 1 }}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <Svg
                    width="100%"
                    height={layout.height}
                    viewBox={'0 0 200 ' + layout.height}
                    preserveAspectRatio="none"
                  >
                    <Defs>
                      {branches.map((b, i) => (
                        <LinearGradient key={b.key} id={'flow' + i} x1="0" x2="100%" y1="0" y2="0">
                          <Stop offset="0" stopColor={colors.primary} stopOpacity={0.58} />
                          <Stop offset="0.67" stopColor={shades[i]} stopOpacity={0.8} />
                          <Stop offset="1" stopColor={shades[i]} stopOpacity={0.95} />
                        </LinearGradient>
                      ))}
                    </Defs>
                    {layout.bands.map((b, i) => (
                      <Band
                        key={branches[i].key}
                        path={b.path}
                        select={setPicked}
                        branchKey={branches[i].key}
                        selected={branches[i] === active}
                        paint={'url(#flow' + i + ')'}
                      />
                    ))}
                    {layout.bands.map((b, i) => (
                      <Rect
                        key={branches[i].key}
                        x={194}
                        y={b.end}
                        height={b.w}
                        width={6}
                        rx={2}
                        fill={shades[i]}
                      />
                    ))}
                    {income > 0 && (
                      <Rect
                        x={1}
                        width={7}
                        y={(layout.height - layout.trunk) / 2}
                        height={(layout.trunk * income) / total}
                        fill={colors.primary}
                      />
                    )}
                    {gap > 0 && (
                      <Rect
                        x={1}
                        width={7}
                        y={(layout.height - layout.trunk) / 2 + (layout.trunk * income) / total}
                        height={(layout.trunk * gap) / total}
                        fill={colors.slice.free}
                      />
                    )}
                    {refunds > 0 && (
                      <Rect
                        x={1}
                        width={7}
                        y={(layout.height + layout.trunk) / 2 - (layout.trunk * refunds) / total}
                        height={(layout.trunk * refunds) / total}
                        fill={colors.slice.saved}
                      />
                    )}
                  </Svg>
                </View>
                <View style={{ width: stacked ? '53%' : '42%' }}>
                  {branches.map((b, i) => (
                    <ScaleButton
                      key={b.key}
                      accessibilityRole="button"
                      accessibilityLabel={b.name + ', ' + money(b.amount)}
                      accessibilityState={{ selected: b === active }}
                      onPress={() => setPicked(b.key)}
                      style={[
                        s.node,
                        { height: layout.bands[i].h },
                        active === b && {
                          backgroundColor: softTint(accent, 0.14),
                          borderColor: softTint(accent, 0.42),
                        },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={s.sub}>
                          {b.name}
                        </Text>
                        <Text numberOfLines={1} adjustsFontSizeToFit style={s.value}>
                          {money(b.amount)}
                        </Text>
                      </View>
                      {active === b && (
                        <View style={s.check}>
                          <Feather name="check" size={12} color={colors.onInk} />
                        </View>
                      )}
                    </ScaleButton>
                  ))}
                </View>
              </View>
              <SolidFade key={active.key} play={picked !== null}>
                {active.key === 'kept' ? (
                  <View style={s.card}>{detail}</View>
                ) : (
                  <ScaleButton
                    style={[s.card, { backgroundColor: softTint(accent, 0.1) }]}
                    accessibilityRole="button"
                    accessibilityHint={detailLink}
                    onPress={() =>
                      active.id ? onOpen(active.id) : onJump(active.key === 'rest' ? 'allCategories' : 'cats')
                    }
                  >
                    {detail}
                    <View style={s.link}>
                      <Text style={s.linkText}>{detailLink}</Text>
                      <Feather name="arrow-right" size={15} color={colors.link} />
                    </View>
                  </ScaleButton>
                )}
              </SolidFade>
            </>
          )
        )}
      </SolidFade>
    </View>
  );
});
const s = themedStyles(() =>
  StyleSheet.create({
    sub: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textSecondary },
    body: { marginBottom: 2 },
    plot: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      borderRadius: theme.radius.xl,
      marginBottom: 10,
    },
    copy: { fontFamily: theme.font.body, fontSize: 13, lineHeight: 18, color: theme.colors.textSecondary },
    bold: { fontFamily: theme.font.bodyBold, fontSize: 14, color: theme.colors.textPrimary },
    diagram: { flexDirection: 'row', gap: 6, marginVertical: 9 },
    node: {
      borderWidth: 1,
      borderColor: 'transparent',
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: 10,
      paddingRight: 4,
      borderRadius: 15,
    },
    check: {
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: theme.colors.ink,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dot: { width: 9, height: 9, borderRadius: 5 },
    value: {
      fontFamily: theme.font.bodyBold,
      fontSize: 16,
      color: theme.colors.textPrimary,
      marginTop: 2,
      fontVariant: ['tabular-nums'],
    },
    card: {
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.home.surface,
      paddingHorizontal: 16,
      paddingTop: 11,
      paddingBottom: 10,
      marginBottom: 8,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 3,
    },
    name: {
      fontFamily: theme.font.roundedBold,
      fontSize: 17,
      marginRight: 'auto',
      color: theme.colors.textPrimary,
      flexShrink: 1,
    },
    link: { marginTop: 5, flexDirection: 'row', alignItems: 'center', gap: 8 },
    linkText: { color: theme.colors.link, fontFamily: theme.font.bodyMedium, fontSize: 14 },
  })
);
