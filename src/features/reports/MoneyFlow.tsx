import { useStacked } from '@/hooks/useStacked';
import { ReportSky } from './ReportSky';
import { homeInk } from '@/features/home/homeInk';
import { SegmentedControl } from '@/components/SegmentedControl';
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
import { CountUpAmount } from '@/components/CountUpAmount';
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

export type FlowDestination = 'cats' | 'trends' | 'allCategories';
export const MoneyFlow = memo(function MoneyFlow({
  current,
  previous,
  inProgress,
  periodName,
  onJump,
  onOpen,
  calendar,
  days,
  toggleCalendar,
  children,
}: {
  current: PeriodComparison['current'];
  previous: PeriodComparison['previous'];
  inProgress: boolean;
  periodName: string;
  onJump: (target: FlowDestination) => void;
  onOpen: (id: string) => void;
  calendar?: ReactNode;
  days: boolean;
  toggleCalendar?: () => void;
  children: ReactNode;
}) {
  const model = useMemo(() => moneyFlow(current, previous), [current, previous]);
  const { income, spent, kept, gap, refunds, total, branches, delta, driver, excess } = model;
  const [picked, setPicked] = useState<string | null>(null);
  const [compare, setCompare] = useState(false);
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
            ? money(active?.prior ?? 0) + ' last full period.'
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
      <View style={s.summary}>
        <View style={s.sky}>
          {!stacked && <ReportSky />}
          <View style={!stacked && { width: '61%' }}>
            <Text style={s.sub}>
              {gap ? 'Shortfall' : 'Kept'} · {periodName}
            </Text>
            <CountUpAmount
              key={gap ? 'gap' : 'kept'}
              minor={gap || kept}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit
              style={[s.figure, { color: outcomeColor }]}
            />
          </View>
        </View>
        <View style={[s.metrics, stacked && s.stack]}>
          {(['Income', 'Spent'] as const).map((label) => {
            const incoming = label === 'Income';
            const ink = incoming ? colors.incomeText : colors.expenseText;
            return (
              <View key={label} style={[s.metric, !stacked && { flex: 1 }]}>
                <View style={[s.badge, { backgroundColor: softTint(ink, 0.11) }]}>
                  <Feather name={incoming ? 'arrow-down-left' : 'arrow-up-right'} size={16} color={ink} />
                </View>
                <View style={[{ flex: 1 }, stacked && s.inline]}>
                  <Text style={s.sub}>{label}</Text>
                  <Text style={s.bold} adjustsFontSizeToFit numberOfLines={stacked ? undefined : 1}>
                    {money(incoming ? income : spent)}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>
      {calendar && (
        <View style={s.viewSwitch}>
          <SegmentedControl
            ledgerStyle
            compact
            options={[
              { label: 'Money flow', value: 'flow' },
              { label: 'Calendar', value: 'days' },
            ]}
            value={days ? 'days' : 'flow'}
            onChange={(value) => {
              if ((value === 'days') !== days) toggleCalendar?.();
            }}
          />
        </View>
      )}
      {!(days && calendar) && refunds > 0 && (
        <Text style={s.sub}>{money(refunds)} in net refunds offset the category totals below.</Text>
      )}
      {excess > 0 && <Text style={s.sub}>Refunds exceeded spending by {money(excess)}.</Text>}
      {days && calendar ? (
        <SolidFade>{calendar}</SolidFade>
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
            <SolidFade key={active.key}>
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
      <View style={[s.actions, stacked && s.stack]}>
        <ScaleButton
          accessibilityLabel="Compare spending"
          accessibilityRole="button"
          accessibilityState={{ expanded: compare }}
          style={[s.action, !stacked && { flex: 1.3 }, compare && s.selected]}
          onPress={() => setCompare((v) => !v)}
        >
          <Feather name="trending-up" size={16} color={colors.link} />
          <View style={{ flexShrink: 1 }}>
            <Text style={s.actionText}>Compare</Text>
            {!inProgress && <Text style={s.sub}>{change(delta)}</Text>}
          </View>
          <Feather name={compare ? 'chevron-up' : 'chevron-down'} size={16} color={colors.link} />
        </ScaleButton>
        <ScaleButton
          accessibilityRole="button"
          accessibilityLabel="Jump to trends"
          style={[s.action, !stacked && { flex: 1 }]}
          onPress={() => onJump('trends')}
        >
          <Feather name="bar-chart-2" size={16} color={colors.link} />
          <Text style={s.actionText}>History</Text>
          <Feather name="arrow-down" size={15} color={colors.link} />
        </ScaleButton>
      </View>
      {compare && <SolidFade>{children}</SolidFade>}
    </View>
  );
});
const s = themedStyles(() =>
  StyleSheet.create({
    sub: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textSecondary },
    viewSwitch: { marginTop: 4 },
    summary: {
      backgroundColor: theme.colors.home.surface,
      borderRadius: 24,
      overflow: 'hidden',
    },
    sky: {
      backgroundColor: homeInk.panelTop,
      paddingHorizontal: 16,
      paddingVertical: 13,
      minHeight: 88,
      justifyContent: 'center',
      overflow: 'hidden',
    },
    metrics: {
      flexDirection: 'row',
      gap: 12,
      paddingVertical: 10,
      paddingHorizontal: 16,
    },
    metric: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    inline: {
      flexDirection: 'row',
      alignItems: 'baseline',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      gap: 4,
    },
    badge: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
    stack: { flexDirection: 'column', alignItems: 'stretch', gap: 6 },
    figure: {
      fontSize: 35,
      fontFamily: theme.font.bodyBold,
      letterSpacing: -1.3,
      color: theme.colors.textPrimary,
      marginTop: 3,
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
      borderRadius: 17,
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
    actions: { flexDirection: 'row', gap: 8, marginBottom: 6 },
    action: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      minHeight: 44,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 15,
      backgroundColor: theme.colors.home.control,
    },
    selected: { backgroundColor: theme.colors.home.selected },
    actionText: { fontFamily: theme.font.bodyMedium, fontSize: 14, color: theme.colors.textPrimary },
  })
);
