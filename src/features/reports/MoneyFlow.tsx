import { useStacked } from '@/hooks/useStacked';
import { LinearGradient as SurfaceGradient } from 'expo-linear-gradient';
import { Amount } from '@/components/Amount';
import { ModalSheet } from '@/components/ModalSheet';
import { GrowFill } from '@/components/GrowFill';
import { memo, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect, Path } from 'react-native-svg';
import Animated, { useAnimatedProps, withTiming } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { softTint } from '@/components/softTint';
import { chartColor } from '@/lib/categoryTone';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { Text } from '@/components/Text';
import { ScaleButton } from '@/components/ScaleButton';
import { SolidFade } from '@/components/SolidFade';

import { DURATIONS } from '@/lib/motionTimings';
import { timing } from '@/lib/animation';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import type { PeriodComparison } from '@/db/reports';
import { formatMoneyDisplay as money } from '@/lib/money';
import { coveredPct, moneyFlow, ribbons } from './flowModel';
import { roundedMinor } from '@/lib/round';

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
    return {
      opacity: reduce ? opacity : withTiming(opacity, timing(DURATIONS.quick)),
    };
  });
  return <Ribbon onPress={() => select(branchKey)} d={path} fill={paint} animatedProps={animatedProps} />;
});

/** The diagram's labels stop growing here: a node's height is its share of the flow. The card below has the full size. */
const NODE_FONT_SCALE = 1.3;
/** Two lines of name and one of amount at that size. */
const NODE_REFLOW_HEIGHT = 74;
/** The headline figure is large already; grown further it would break in the middle of the number. */
const HEADLINE_FONT_SCALE = 1.2;

const charts = ['Pace', 'Calendar', 'Money flow'] as const;
export type OverviewChart = (typeof charts)[number];
export type FlowDestination = 'cats' | 'income' | 'allCategories';
export const MoneyFlow = memo(function MoneyFlow({
  current,
  previous,
  inProgress,
  periodName,
  comparedTo,
  sameDays,
  below,
  onJump,
  onOpen,
  calendar,
  preferredChart,
  onChart,
  timeline,
  children,
}: {
  current: PeriodComparison['current'];
  previous: PeriodComparison['previous'];
  inProgress: boolean;
  periodName: string;
  /** What the period before is called, for the figures it came to. */
  comparedTo: string;
  /** Both periods counted to the same day. */
  sameDays: boolean;
  /** Shown between the summary and the charts. */
  below?: ReactNode;
  onJump: (target: FlowDestination) => void;
  onOpen: (id: string) => void;
  calendar?: ReactNode;
  preferredChart: OverviewChart;
  onChart: (chart: OverviewChart) => void;
  timeline?: ReactNode;
  children: ReactNode;
}) {
  const model = useMemo(() => moneyFlow(current, previous), [current, previous]);
  const { income, spent, kept, gap, refunds, total, branches, delta, driver, excess } = model;
  const [picked, setPicked] = useState<string | null>(null);
  const [changedChart, setChangedChart] = useState(false);
  const [compare, setCompare] = useState(false);
  const [sum, setSum] = useState(false);
  const { fontScale } = useWindowDimensions();
  // Past the reflow size a name takes two lines (Text lets one-line labels wrap), so each node needs the room for them.
  const nodeHeight =
    fontScale > theme.accessibility.reflowFontScale
      ? Math.max(NODE_REFLOW_HEIGHT, Math.ceil(46 * fontScale))
      : Math.ceil(46 * Math.max(1, fontScale));
  const layout = useMemo(() => ribbons(branches, total, nodeHeight), [branches, total, nodeHeight]);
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
        ? chartColor(branch.color)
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
            ? money(active?.prior ?? 0) + (sameDays ? ` ${comparedTo}.` : ' last full period.')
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
  const detailLink = active?.id ? 'View entries' : 'View categories';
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
  const outcomeColor = gap ? colors.expenseText : kept ? colors.incomeText : colors.textPrimary;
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
      <View style={s.statement}>
        <SurfaceGradient
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          start={{ x: 1, y: 0 }}
          end={{ x: 0.12, y: 1 }}
          colors={[
            softTint(gap ? colors.coral : colors.collection.goals, 0.26),
            softTint(colors.collection.budgets, 0.09),
            softTint(colors.collection.budgets, 0),
          ]}
        />
        <View style={s.head}>
          <Text style={s.eyebrow}>
            {gap ? 'Shortfall' : 'Kept'} · {periodName}
            {inProgress ? ' so far' : ''}
          </Text>
          <ScaleButton
            accessibilityRole="button"
            accessibilityLabel="Compare spending"
            accessibilityState={{ expanded: compare }}
            onPress={() => setCompare(true)}
            style={s.compare}
          >
            <Feather name="repeat" size={14} color={colors.link} />
            <Text style={s.linkText}>Compare</Text>
          </ScaleButton>
        </View>
        <ScaleButton
          accessibilityRole="button"
          accessibilityLabel={`${gap ? 'Shortfall' : 'Kept'}, ${money(gap || kept)}. How it adds up`}
          onPress={() => setSum(true)}
        >
          <Amount
            minor={gap || kept}
            style={[s.amount, { color: outcomeColor }]}
            maxFontSizeMultiplier={HEADLINE_FONT_SCALE}
            adjustsFontSizeToFit
            numberOfLines={1}
          />
          <Text style={s.sub}>
            {income > 0 &&
              (gap
                ? 'Income covered ' + coveredPct(income, spent) + '% of spending · '
                : 100 - Math.round((spent / income) * 100) + '% of income kept, including savings · ')}
            <Text style={s.linkText}>How it adds up ›</Text>
          </Text>
        </ScaleButton>
        <View style={[s.metrics, stacked && { flexDirection: 'column' }]}>
          {(['Income', 'Spent'] as const).map((label) => {
            const incoming = label === 'Income';
            const color = incoming ? colors.incomeText : colors.expenseText;
            const value = incoming ? income : spent;
            const before = roundedMinor(incoming ? previous.incomeMinor : previous.expenseMinor);
            // Day for day, the difference is the news; against a whole period, the figure it came to.
            const beforeText = !sameDays
              ? `${money(before)} in ${comparedTo}`
              : value === before
                ? `Same as ${comparedTo}`
                : `${money(Math.abs(value - before))} ${value > before ? 'more' : 'less'} than ${comparedTo}`;
            return (
              <ScaleButton
                key={label}
                style={[
                  s.metric,
                  !stacked && { flex: 1 },
                  { backgroundColor: incoming ? colors.incomeTint : colors.expenseTint },
                ]}
                accessibilityRole="button"
                accessibilityLabel={incoming ? 'Explore income' : 'Explore spending'}
                accessibilityValue={{
                  text: before > 0 ? `${money(value)}, ${beforeText}` : money(value),
                }}
                onPress={() => onJump(incoming ? 'income' : 'cats')}
              >
                <View style={s.line}>
                  <Feather name={incoming ? 'arrow-down-left' : 'arrow-up-right'} color={color} size={15} />
                  <Text style={[s.caption, { color }]}>{label}</Text>
                  <Feather name="chevron-right" size={14} color={color} />
                </View>
                <Amount style={s.metricAmount} minor={value} adjustsFontSizeToFit numberOfLines={1} />
                {before > 0 && <Text style={s.before}>{beforeText}</Text>}
                <View style={s.track}>
                  <GrowFill
                    animKey={'snapshot:' + periodName + label}
                    pct={(100 * value) / Math.max(1, income, spent)}
                    style={{ height: 4, backgroundColor: incoming ? colors.slice.saved : colors.coral }}
                  />
                </View>
              </ScaleButton>
            );
          })}
        </View>
        {refunds > 0 && <Text style={s.sub}>{money(refunds)} in refunds offset category spending.</Text>}
        {excess > 0 && <Text style={s.sub}>Refunds exceeded spending by {money(excess)}.</Text>}
      </View>
      {below}
      {available.length > 1 && (
        <View accessibilityRole="tablist" style={s.views}>
          {available.map((label) => {
            const selected = label === chart;
            return (
              <ScaleButton
                key={label}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => {
                  if (!selected) {
                    setChangedChart(true);
                    onChart(label);
                  }
                }}
                style={[s.view, selected && s.chosen]}
              >
                {!stacked && (
                  <Feather
                    name={label === 'Pace' ? 'activity' : label === 'Calendar' ? 'calendar' : 'git-branch'}
                    size={15}
                    color={selected ? colors.link : colors.textSecondary}
                  />
                )}
                <Text style={selected ? s.linkText : s.sub}>{label}</Text>
              </ScaleButton>
            );
          })}
        </View>
      )}
      <SolidFade key={chart} play={changedChart} style={available.length === 1 && { marginTop: 8 }}>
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
                        <Text
                          numberOfLines={fontScale > theme.accessibility.reflowFontScale ? 2 : 1}
                          maxFontSizeMultiplier={NODE_FONT_SCALE}
                          style={s.sub}
                        >
                          {b.name}
                        </Text>
                        <Text
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          maxFontSizeMultiplier={NODE_FONT_SCALE}
                          style={s.value}
                        >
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
      {sum && (
        <ModalSheet
          visible
          title={gap ? 'How the shortfall adds up' : 'How Kept adds up'}
          onClose={() => setSum(false)}
        >
          {[
            { label: 'Income', value: money(income), color: colors.incomeText },
            { label: 'Spent, refunds taken off', value: '−' + money(spent), color: colors.expenseText },
            { label: gap ? 'Shortfall' : 'Kept', value: money(gap || kept), color: outcomeColor },
          ].map((row) => (
            <View key={row.label} style={s.sumRow} accessible>
              <Text style={[s.name, { flex: 1 }]}>{row.label}</Text>
              <Text style={[s.value, { color: row.color }]}>{row.value}</Text>
            </View>
          ))}
          <Text style={s.copy}>
            {excess > 0
              ? `Refunds exceeded spending by ${money(excess)}.`
              : 'Money moved to savings counts as kept.'}
          </Text>
        </ModalSheet>
      )}
      {compare && (
        <ModalSheet visible title="Compare spending" onClose={() => setCompare(false)}>
          {children}
        </ModalSheet>
      )}
    </View>
  );
});
const s = themedStyles(() =>
  StyleSheet.create({
    sub: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textSecondary },
    statement: {
      overflow: 'hidden',
      backgroundColor: theme.colors.home.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
      paddingHorizontal: 16,
      paddingBottom: 16,
      paddingTop: 5,
      gap: 3,
    },
    eyebrow: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textSecondary },
    compare: { flexDirection: 'row', minHeight: 44, alignItems: 'center', gap: 6, paddingHorizontal: 5 },
    amount: {
      fontSize: 40,
      letterSpacing: -1.4,
      fontFamily: theme.font.bodyBold,
      fontVariant: ['tabular-nums'],
    },
    metrics: { flexDirection: 'row', gap: 10, marginTop: 12 },
    metric: { padding: 11, borderRadius: theme.radius.lg, gap: 5 },
    line: { flexDirection: 'row', gap: 4, alignItems: 'center' },
    caption: { fontSize: 13, fontFamily: theme.font.bodyMedium, flex: 1 },
    before: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
    metricAmount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    track: { height: 4, backgroundColor: theme.colors.inkHairline, borderRadius: 3, overflow: 'hidden' },
    sumRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.divider,
    },
    views: { flexDirection: 'row', flexWrap: 'wrap', gap: 3, marginVertical: 6 },
    view: {
      flexGrow: 1,
      paddingHorizontal: 6,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      borderRadius: 16,
    },
    chosen: { backgroundColor: theme.colors.home.selected },
    plot: {
      paddingHorizontal: 14,
      paddingVertical: 12,
      backgroundColor: theme.colors.home.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
      marginBottom: 12,
    },
    copy: { fontFamily: theme.font.body, fontSize: 13, lineHeight: 18, color: theme.colors.textSecondary },
    bold: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.textPrimary },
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
      backgroundColor: theme.colors.action,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dot: { width: 9, height: 9, borderRadius: 5 },
    value: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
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
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      marginRight: 'auto',
      color: theme.colors.textPrimary,
      flexShrink: 1,
    },
    link: { marginTop: 5, flexDirection: 'row', alignItems: 'center', gap: 8 },
    linkText: { color: theme.colors.link, fontFamily: theme.font.bodyMedium, fontSize: 13 },
  })
);
