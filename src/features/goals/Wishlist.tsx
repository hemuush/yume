import type { Wish } from '@/db/wishlist';
import { readWishlist, type WishData } from './wishlistData';
import { WishOrder } from './WishOrder';
import { useHasChanged } from '@/hooks/useHasChanged';
import { useToday } from '@/hooks/useToday';
import { useCallback, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { ChoiceRow } from '@/components/ChoiceRow';
import { EmptyState } from '@/components/EmptyState';
import { SplitFigure, useBesideFacts } from '@/features/shared/SplitFigure';
import { ProgressRule } from '@/features/shared/ProgressRule';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GAP, ROW_GLYPH, ROW_TEXT } from '@/components/rowMetrics';
import { ErrorNotice } from '@/components/ErrorBanner';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScaleButton } from '@/components/ScaleButton';
import { Text } from '@/components/Text';
import { LoadingRows } from '@/components/ListSkeleton';
import { SolidFade } from '@/components/SolidFade';
import { theme } from '@/constants/theme';
import { FIGURE_SUB, LINK, SECTION_GAP, SECTION_TITLE } from '@/constants/textStyles';
import { SCREEN, tile } from '@/components/screenStyles';
import { plural } from '@/lib/plural';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { dayMonthYear } from '@/lib/dateLabels';
import { formatMoneyExact as money } from '@/lib/money';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { usePrivacy } from '@/theme/PrivacyContext';
import { WishSheet } from './WishSheet';

type Filter = 'all' | 'ready' | 'purchased' | 'removed';
const sections = [
  ['ready', 'Fully reserved'],
  ['saving', 'In progress'],
  ['idea', 'Someday'],
  ['purchased', 'Purchased'],
  ['removed', 'Removed'],
] as const;

export function Wishlist({
  onAllocationChange,
  adding,
  onDrag,
  shared,
  closeAdd,
  onAdd,
}: {
  onAllocationChange?: () => Promise<void>;
  adding: boolean;
  onDrag: (dragging: boolean) => void;
  shared?: { url: string; name: string } | null;
  closeAdd: () => void;
  onAdd: () => void;
}) {
  const { hideAmounts, toggleHideAmounts } = usePrivacy();
  const [data, setData] = useState<WishData>();
  const today = useToday();
  const stacked = useStacked();
  const beside = useBesideFacts(true);
  const [ordering, setOrdering] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const filtered = useHasChanged(filter);
  const [selected, setSelected] = useState<Wish | null>(null);
  const request = useRef(0);
  const load = useCallback(async () => {
    const current = ++request.current;
    const fresh = await readWishlist();
    if (current === request.current) setData(fresh);
  }, []);
  const { reload, loadError } = useScreenLoad(load);
  if (hideAmounts)
    return (
      <EmptyState title="Wishlist amounts are hidden">
        <PrimaryButton compact title="Show amounts" onPress={() => void toggleHideAmounts()} />
      </EmptyState>
    );
  if (loadError && !data)
    return (
      <EmptyState title="Couldn’t load your wishlist" subtitle={loadError}>
        <PrimaryButton compact variant="secondary" title="Retry" onPress={() => void reload()} />
      </EmptyState>
    );
  if (!data)
    return (
      <View style={s.loading}>
        <LoadingRows label="Loading wishlist" rows={4} />
      </View>
    );
  const { active, groups, total, saved, canArrange } = data;
  if (ordering && !adding)
    return (
      <WishOrder
        items={active}
        onDrag={onDrag}
        cancel={() => setOrdering(false)}
        saved={async () => {
          setOrdering(false);
          await reload();
        }}
      />
    );
  const rows = filter === 'all' ? active : groups[filter];
  const shown = sections.filter(
    ([kind]) =>
      (filter === 'all' ? kind !== 'purchased' && kind !== 'removed' : filter === kind) &&
      groups[kind].length > 0
  );
  const figureShown = active.length > 0 && filter !== 'purchased' && filter !== 'removed';
  const meter = saved > 0 && !data.underfunded.size;
  const close = () => {
    setSelected(null);
    closeAdd();
  };
  return (
    <View style={s.page}>
      {loadError && (
        <ErrorNotice
          title="Couldn’t refresh your wishlist"
          detail={loadError}
          onRetry={() => void reload()}
          titleRole="alert"
        />
      )}
      {figureShown && (
        <SplitFigure
          style={s.hero}
          side={[
            { label: 'Set aside', value: money(saved) },
            { label: 'Still needed', value: money(Math.max(0, total - saved)) },
          ]}
          label="Planned purchases"
          figure={money(total)}
          sub={
            <Text style={[s.heroSub, beside]}>
              {plural(active.length, 'wish', 'wishes')}
              {meter
                ? ` · ${saved < total ? Math.min(99, Math.round((100 * saved) / total)) : 100}% set aside`
                : ''}
            </Text>
          }
        >
          {data.underfunded.size > 0 && (
            <Text style={s.short}>
              {data.shortfall > 0
                ? 'Linked accounts short by ' + money(data.shortfall) + ' across all reservations'
                : 'Check unavailable accounts before spending'}
            </Text>
          )}
          {meter && (
            <ProgressRule
              animKey="wishlist-total"
              size="figure"
              pct={(100 * saved) / total}
              style={s.heroRule}
            />
          )}
        </SplitFigure>
      )}
      {data.hasItems && (
        <ChoiceRow<Filter>
          label="Wishlist filter"
          intrinsic
          // Larger text: a second line, as the last choice (Removed) ran off the screen.
          wrap={stacked}
          options={[
            { value: 'all', label: 'Active' },
            { value: 'ready', label: 'Ready' },
            { value: 'purchased', label: 'Purchased' },
            { value: 'removed', label: 'Removed' },
          ]}
          value={filter}
          onChange={setFilter}
        />
      )}
      <SolidFade key={filter} play={filtered}>
        {rows.length === 0 && (
          <EmptyState
            scene="wish"
            title={filter === 'all' ? 'No wishes yet' : 'No wishes here yet'}
            subtitle={
              filter === 'all' ? 'Save something to buy later.' : 'Your other wishes are under Active.'
            }
          >
            <PrimaryButton
              title={filter === 'all' ? 'Add a wish' : 'View active wishes'}
              onPress={filter === 'all' ? onAdd : () => setFilter('all')}
            />
          </EmptyState>
        )}
        {shown.map(([kind, title], place) => {
          const group = groups[kind];
          return (
            <View key={kind} style={place > 0 ? [s.section, s.sectionNext] : s.section}>
              <View style={s.headingRow}>
                <Text accessibilityRole="header" style={s.heading}>
                  {title}
                </Text>
                {/* Beside the first list it arranges. */}
                {place === 0 && figureShown && canArrange && (
                  <ScaleButton
                    style={s.sort}
                    accessibilityLabel="Arrange wishlist"
                    accessibilityRole="button"
                    onPress={() => setOrdering(true)}
                  >
                    <Text style={s.sortText}>Arrange</Text>
                  </ScaleButton>
                )}
              </View>
              <View style={s.list}>
                {group.map((w, i) => {
                  const hasAccount = !!w.account && data.allocations.has(w.account);
                  const short = data.underfunded.has(w.id);
                  const badge = short ? 'warn' : kind === 'ready' || w.purchase ? 'good' : 'plain';
                  const info = w.purchase
                    ? w.bought
                      ? dayMonthYear(w.bought)
                      : 'Expense unavailable'
                    : w.archived
                      ? 'Reservation released'
                      : [
                          data.underfunded.has(w.id) ? 'Check account balance' : null,
                          w.priority === 'high' ? 'High priority' : null,
                          w.account ? money(w.reserved) + ' set aside' : null,
                          w.target ? 'By ' + dayMonthYear(w.target) : null,
                          w.reminder && w.reminder >= today
                            ? w.reminder === today
                              ? 'Review today'
                              : 'Reminder ' + dayMonthYear(w.reminder)
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ');
                  return (
                    <ScaleButton
                      key={w.id}
                      accessibilityRole="button"
                      accessibilityLabel={['Open ' + w.name, money(w.actual ?? w.price), info]
                        .filter(Boolean)
                        .join(', ')}
                      style={s.wish}
                      onPress={() => setSelected(w)}
                    >
                      <View style={s.row}>
                        <IconBadge tone={badge}>
                          <Feather
                            name={
                              w.purchase
                                ? 'shopping-bag'
                                : kind === 'ready'
                                  ? 'check'
                                  : w.account
                                    ? 'lock'
                                    : 'heart'
                            }
                            color={badgeInk(badge)}
                            size={ROW_GLYPH}
                          />
                        </IconBadge>
                        <View style={s.main}>
                          <View style={s.line}>
                            <Text numberOfLines={2} style={s.title}>
                              {w.name}
                            </Text>
                            <Text style={s.value} numberOfLines={1} adjustsFontSizeToFit>
                              {money(w.actual ?? w.price)}
                            </Text>
                          </View>
                          {!!info && <Text style={[s.detail, short && s.detailShort]}>{info}</Text>}
                        </View>
                        <Feather name="chevron-right" size={15} color={theme.colors.textMuted} />
                      </View>
                      {hasAccount && !short ? (
                        <ProgressRule
                          animKey={'wish:' + w.id}
                          pct={(100 * w.reserved) / w.price}
                          style={s.rule}
                        />
                      ) : (
                        i < group.length - 1 && <View style={s.plainRule} />
                      )}
                    </ScaleButton>
                  );
                })}
              </View>
            </View>
          );
        })}
      </SolidFade>
      {(adding || selected) && (
        <WishSheet
          key={shared?.url ?? selected?.id ?? 'new'}
          shared={shared}
          data={data}
          item={adding ? undefined : (selected ?? undefined)}
          close={close}
          onChanged={async (next) => {
            close();
            setFilter(next);
            await Promise.all([reload(), onAllocationChange?.()]);
          }}
        />
      )}
    </View>
  );
}
const s = themedStyles(() =>
  StyleSheet.create({
    page: { marginHorizontal: SCREEN.gutter, gap: 12 },
    headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    // 44 tall to press, on a 20 dp line: the rest reaches into the gaps above and below.
    sort: {
      minWidth: 48,
      minHeight: 44,
      marginVertical: -12,
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    sortText: LINK,
    loading: { margin: SCREEN.gutter },
    hero: { marginHorizontal: 0 },
    heroSub: { ...FIGURE_SUB, fontVariant: ['tabular-nums'] },
    heroRule: { marginTop: 12, marginBottom: 6 },
    short: { ...FIGURE_SUB, marginTop: 6, color: theme.colors.warnInk },
    // The page's own gap makes up the rest of the space over the first one.
    section: { gap: SECTION_GAP.bottom, marginTop: SECTION_GAP.top - 12 },
    sectionNext: { marginTop: SECTION_GAP.top },
    heading: SECTION_TITLE,
    list: tile(),
    wish: { minHeight: 54 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      paddingVertical: theme.space.row,
      minHeight: 52,
    },
    rule: { marginLeft: ROW_TEXT, marginBottom: 14 },
    plainRule: {
      height: 1,
      marginLeft: ROW_TEXT,
      backgroundColor: theme.colors.borderSoft,
    },
    main: { flex: 1, minWidth: 0 },
    line: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      flexWrap: 'wrap',
    },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
      flexShrink: 1,
    },
    value: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    detail: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    detailShort: { color: theme.colors.warnInk },
  })
);
