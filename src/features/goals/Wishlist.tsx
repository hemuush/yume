import type { Wish } from '@/db/wishlist';
import { readWishlist, type WishData } from './wishlistData';
import { WishOrder } from './WishOrder';
import { useHasChanged } from '@/hooks/useHasChanged';
import { useToday } from '@/hooks/useToday';
import { useCallback, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Feather from '@expo/vector-icons/Feather';
import { ChoiceRow } from '@/components/ChoiceRow';
import { EmptyState } from '@/components/EmptyState';
import { LimitMeter } from '@/components/LimitMeter';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScaleButton } from '@/components/ScaleButton';
import { Text } from '@/components/Text';
import { LoadingRows } from '@/components/ListSkeleton';
import { SolidFade } from '@/components/SolidFade';
import { theme } from '@/constants/theme';
import { SECTION_TITLE } from '@/constants/textStyles';
import { groupedSurface, SCREEN } from '@/components/screenStyles';
import { plural } from '@/lib/plural';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { dayMonthYear } from '@/lib/dateLabels';
import { formatMoneyExact as money } from '@/lib/money';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { usePrivacy } from '@/theme/PrivacyContext';
import { homeInk } from '@/theme/ink';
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
  const close = () => {
    setSelected(null);
    closeAdd();
  };
  return (
    <View style={s.page}>
      {loadError && (
        <View style={s.stale}>
          <Text style={s.staleText}>Couldn’t refresh your wishlist: {loadError}</Text>
          <PrimaryButton compact variant="secondary" title="Retry" onPress={() => void reload()} />
        </View>
      )}
      {active.length > 0 && filter !== 'purchased' && filter !== 'removed' && (
        <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={s.hero}>
          <View style={s.line}>
            <Text style={s.caption}>Planned purchases</Text>
            {canArrange ? (
              <ScaleButton
                style={s.sort}
                accessibilityLabel="Arrange wishlist"
                accessibilityRole="button"
                onPress={() => setOrdering(true)}
              >
                <Feather name="sliders" size={15} color={homeInk.text} />
                <Text style={s.caption}>Arrange</Text>
              </ScaleButton>
            ) : (
              <Feather name="shopping-bag" size={20} color={homeInk.text} />
            )}
          </View>
          <Text numberOfLines={1} adjustsFontSizeToFit style={s.total}>
            {money(total)}
          </Text>
          <Text style={s.caption}>
            {plural(active.length, 'wish', 'wishes')} · {money(saved)} set aside
          </Text>
          {data.underfunded.size > 0 && (
            <Text style={s.caption}>
              {data.shortfall > 0
                ? 'Linked accounts short by ' + money(data.shortfall) + ' across all reservations'
                : 'Check unavailable accounts before spending'}
            </Text>
          )}
          {saved > 0 && !data.underfunded.size && (
            <LimitMeter tone="ok" animKey="wishlist-total" pct={(100 * saved) / total} />
          )}
        </LinearGradient>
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
        {sections.map(([kind, title]) => {
          if (filter === 'all' ? kind === 'purchased' || kind === 'removed' : filter !== kind) return null;
          const group = groups[kind];
          if (!group.length) return null;
          return (
            <View key={kind} style={s.section}>
              <Text accessibilityRole="header" style={s.heading}>
                {title}
              </Text>
              <View style={s.list}>
                {group.map((w, i) => {
                  const hasAccount = !!w.account && data.allocations.has(w.account);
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
                      style={[s.row, i > 0 && s.divider]}
                      onPress={() => setSelected(w)}
                    >
                      <View style={s.badge}>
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
                          color={theme.colors.link}
                          size={18}
                        />
                      </View>
                      <View style={s.main}>
                        <View style={s.line}>
                          <Text numberOfLines={2} style={s.title}>
                            {w.name}
                          </Text>
                          <Text style={s.value} numberOfLines={1} adjustsFontSizeToFit>
                            {money(w.actual ?? w.price)}
                          </Text>
                        </View>
                        {!!info && <Text style={s.detail}>{info}</Text>}
                        {hasAccount && !data.underfunded.has(w.id) && (
                          <LimitMeter tone="ok" animKey={'wish:' + w.id} pct={(100 * w.reserved) / w.price} />
                        )}
                      </View>
                      <Feather name="chevron-right" size={15} color={theme.colors.textMuted} />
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
    sort: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
    page: { marginHorizontal: SCREEN.gutter, gap: 12 },
    loading: { margin: 20 },
    stale: { gap: 8 },
    staleText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.expenseText },
    hero: {
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      paddingHorizontal: 14,
      paddingVertical: 12,
      gap: 6,
      ...theme.shadow.card,
    },
    caption: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    total: {
      fontFamily: theme.font.bodyBold,
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -0.8,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    section: { gap: 8, marginBottom: 16 },
    heading: SECTION_TITLE,
    list: { ...groupedSurface.frame, paddingHorizontal: SCREEN.rowInset },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, minHeight: 56 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    badge: {
      height: 36,
      width: 36,
      borderRadius: theme.radius.xl,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.selected,
    },
    main: { flex: 1, gap: 5 },
    line: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      flexWrap: 'wrap',
    },
    title: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.textPrimary, flexShrink: 1 },
    value: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    detail: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
  })
);
