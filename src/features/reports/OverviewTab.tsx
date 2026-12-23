import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { MAX_FONT_SCALE, Text } from '@/components/Text';
import { EmptyState } from '@/components/EmptyState';
import { useContentWidth } from '@/components/ColumnFrame';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useSwipeStep } from '@/hooks/useSwipeStep';
import { timing } from '@/lib/animation';
import { DURATIONS } from '@/lib/motionTimings';
import type { PeriodComparison } from '@/db/reports';
import type { ReportWindow } from '@/lib/period';
import type { Category, DateRange } from '@/types';
import { CategoryPanel } from './CategoryPanel';
import { reportMoney as money } from './reportMoney';
import { ReportTop } from './ReportTop';
import { overviewTop } from './reportTops';
import { ramp, SpendBlock, TILE_GAP } from './SpendBlock';
import { spendBlocks, whatChanged } from './spendBlocks';
import { comparedWith } from './versus';
import { BudgetsLine, WhatChanged } from './WhatChanged';
import type { BudgetRowLine, MonthInputs } from './useReportsData';
import type { BudgetCover } from './reportsInsights';

/**
 * The period: a card with what was spent and where the income stands, then the spending as one block. A category's tile
 * grows into its days and entries in place, and Back returns to the block.
 */
export const OverviewTab = memo(function OverviewTab({
  cursor,
  range,
  periodName,
  byMonth,
  today,
  current,
  previous,
  detailsReady,
  detailsFailed,
  budget,
  budgetRows,
  monthInputs,
  categories,
  catById,
  version,
  openId,
  onOpen,
  onClose,
  onOpenCategory,
  onBreakdown,
  onChanged,
  onStep,
}: {
  cursor: ReportWindow;
  range: DateRange;
  periodName: string;
  /** A year or a long custom range: drawn by month. */
  byMonth: boolean;
  /** Today's date (ISO). */
  today: string;
  current: PeriodComparison['current'];
  previous: PeriodComparison['previous'];
  detailsReady: boolean;
  detailsFailed: boolean;
  budget: BudgetCover | null;
  budgetRows: BudgetRowLine[];
  /** This month's bills; null for any other period. */
  monthInputs: MonthInputs | null;
  categories: Category[];
  catById: Map<string, Category>;
  version: number;
  /** The category open in place of the block. */
  openId: string | null;
  onOpen: (id: string) => void;
  onClose: () => void;
  /** Opens the category's own page. */
  onOpenCategory: (id: string) => void;
  onBreakdown: () => void;
  onChanged: () => void;
  /** A sideways swipe over the block: -1 is the period before, 1 the one after. */
  onStep: (direction: -1 | 1) => void;
}) {
  const reduce = useReduceMotion();
  const { fontScale } = useWindowDimensions();
  const width = Math.max(1, useContentWidth() - 2 * SCREEN.gutter);
  const blockWidth = width + 2 * TILE_GAP;
  const scale = Math.min(MAX_FONT_SCALE, Math.max(1, fontScale));
  const inProgress = range.end >= today;
  const running = cursor.granularity === 'month' && cursor.offset === 0;
  const waiting = running && !detailsReady && !detailsFailed;
  const dueMinor = monthInputs?.stillDueMinor ?? 0;
  const model = useMemo(
    () => spendBlocks(current, dueMinor, blockWidth, scale),
    [current, dueMinor, blockWidth, scale]
  );
  const { height } = model;
  const changes = useMemo(
    () => whatChanged(current.categoryBreakdown, previous.categoryBreakdown),
    [current, previous]
  );
  const against = useMemo(() => comparedWith(cursor, inProgress), [cursor, inProgress]);
  const iconOf = useCallback((id: string) => catById.get(id)?.icon, [catById]);

  const item = openId ? current.categoryBreakdown.find((c) => c.categoryId === openId) : undefined;
  const open = item != null;
  // The category stays in the tree while its page shrinks back into the block.
  const [lastId, setLastId] = useState<string | null>(null);
  const shownItem = item ?? current.categoryBreakdown.find((c) => c.categoryId === lastId);
  const [headHeight, setHeadHeight] = useState(0);
  const zoom = useSharedValue(open ? 1 : 0);
  const heading = useRef(open);
  useLayoutEffect(() => {
    if (openId) setLastId(openId);
    if (heading.current === open) return;
    heading.current = open;
    const to = open ? 1 : 0;
    zoom.set(reduce ? to : withTiming(to, timing(DURATIONS.zoom)));
  }, [open, openId, reduce, zoom]);
  useEffect(() => {
    if (open || lastId == null) return;
    const timer = setTimeout(() => setLastId(null), reduce ? 0 : DURATIONS.zoom + 40);
    return () => clearTimeout(timer);
  }, [open, lastId, reduce]);
  useEffect(() => () => cancelAnimation(zoom), [zoom]);
  // The category left this period (its last entry was deleted): back to the block.
  useEffect(() => {
    if (openId && !open) onClose();
  }, [openId, open, onClose]);
  useEffect(() => {
    if (!open) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [open, onClose]);

  const swipe = useSwipeStep(
    () => onStep(-1),
    () => onStep(1)
  );
  const front = useAnimatedStyle(() => ({ opacity: 1 - ramp(0, 0.4, zoom.value) }));
  const page = useAnimatedStyle(() => ({ opacity: ramp(0.5, 1, zoom.value) }));
  // A category folded into "more", or listed under What changed only, has no tile to grow from: its page fades in.
  const to = useMemo(
    () => ({ x: 0, y: -headHeight, w: blockWidth, h: height + headHeight }),
    [headHeight, blockWidth, height]
  );

  const excess = current.excessRefundMinor ?? 0;
  const budgets = detailsReady && budget && <BudgetsLine budget={budget} rows={budgetRows} />;
  const { income, spent, due, left, refunds } = model;
  const top = overviewTop({
    income,
    spent,
    due,
    left,
    beforeMinor: previous.expenseMinor,
    against,
    inProgress,
    waiting,
  });
  if (model.tiles.length === 0 && excess <= 0)
    return (
      <View style={s.wrap}>
        {(income > 0 || due > 0) && <ReportTop {...top} />}
        <EmptyState
          scene="chart"
          title="Nothing spent in this period"
          subtitle="Use the arrows to look back at an earlier period."
        />
        {budgets}
      </View>
    );

  const panel = shownItem && (
    <CategoryPanel
      key={shownItem.categoryId}
      item={shownItem}
      previousMinor={
        previous.categoryBreakdown.length > 0
          ? (previous.categoryBreakdown.find((c) => c.categoryId === shownItem.categoryId)?.totalMinor ?? 0)
          : null
      }
      against={against}
      spentMinor={current.expenseMinor}
      budget={detailsReady ? budgetRows.find((b) => b.id === shownItem.categoryId) : undefined}
      range={range}
      byMonth={byMonth}
      periodName={periodName}
      version={version}
      categories={categories}
      catById={catById}
      onClose={onClose}
      onOpenCategory={onOpenCategory}
      onChanged={onChanged}
    />
  );
  return (
    <View style={s.wrap}>
      {/* The block stays drawn under the open category, so going back starts at once. */}
      <View
        style={open && s.behind}
        pointerEvents={open ? 'none' : 'auto'}
        accessibilityElementsHidden={open}
        importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
        {...swipe.panHandlers}
      >
        <Animated.View style={[s.lead, front]} onLayout={(e) => setHeadHeight(e.nativeEvent.layout.height)}>
          <ReportTop {...top} />
          {refunds > 0 && <Text style={s.line}>{money(refunds)} in refunds offset category spending.</Text>}
          {excess > 0 && <Text style={s.line}>Refunds exceeded spending by {money(excess)}.</Text>}
        </Animated.View>
        {model.tiles.length > 0 && (
          <SpendBlock
            tiles={model.tiles}
            height={height}
            scale={scale}
            iconOf={iconOf}
            totalMinor={spent + refunds}
            picked={shownItem?.categoryId ?? null}
            to={to}
            zoom={zoom}
            onOpen={onOpen}
            onRest={onBreakdown}
          />
        )}
        <Animated.View style={front}>
          <WhatChanged changes={changes} against={against} iconOf={iconOf} onOpen={onOpen} />
          {budgets}
        </Animated.View>
      </View>
      {panel && (
        <Animated.View
          style={[!open && s.leaving, page]}
          pointerEvents={open ? 'auto' : 'none'}
          accessibilityViewIsModal={open}
        >
          {panel}
        </Animated.View>
      )}
    </View>
  );
});

const s = themedStyles(() =>
  StyleSheet.create({
    wrap: { paddingTop: 10 },
    lead: { paddingBottom: 10 },
    behind: { position: 'absolute', top: 10, left: 0, right: 0 },
    leaving: { position: 'absolute', top: 10, left: 0, right: 0 },
    line: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
      paddingTop: 8,
    },
  })
);
