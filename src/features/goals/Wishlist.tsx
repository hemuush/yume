import { listWishes, saveWish, type Wish } from '@/db/wishlist';
import { readWishlist, type WishData, type WishRow } from './wishlistData';
import { WishOrder } from './WishOrder';
import { useToday } from '@/features/budgets/useToday';
import { useCallback, useRef, useState } from 'react';
import { Pressable, View, StyleSheet } from 'react-native';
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
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { dayMonthMaybeYear, dayMonthYear } from '@/lib/dateLabels';
import { GoalRing } from '@/components/GoalRing';
import { balanceStyles as balance } from '@/components/BalanceSummary';
import { useUndoToast } from '@/components/UndoToast';
import { showAlert } from '@/components/AppDialog';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import { formatMoneyExact as money } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import { usePrivacy } from '@/theme/PrivacyContext';
import { homeInk } from '@/features/home/homeInk';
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
  const [ordering, setOrdering] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<Wish | null>(null);
  const { show: showUndo } = useUndoToast();
  const settingAside = useRef(false);
  const request = useRef(0);
  const load = useCallback(async () => {
    const current = ++request.current;
    const fresh = await readWishlist();
    if (current === request.current) setData(fresh);
  }, []);
  const { reload, loadError } = useScreenLoad(load);
  /** Sets aside the rest of a wish from its own account, with Undo. */
  const setAside = async (w: WishRow) => {
    if (settingAside.current) return;
    settingAside.current = true;
    const refresh = () => Promise.all([reload(), onAllocationChange?.()]);
    try {
      await saveWish({ ...w, reserved: w.price }, w);
      haptics.confirm();
      showUndo(`Set aside ${money(w.price - w.reserved)} for ${w.name}`, async () => {
        const now = (await listWishes()).find((item) => item.id === w.id);
        if (now) await saveWish({ ...now, reserved: w.reserved }, now);
        await refresh();
      });
      await refresh();
    } catch (e) {
      showAlert('Couldn’t set the money aside', errorMessage(e));
    } finally {
      settingAside.current = false;
    }
  };
  if (hideAmounts)
    return (
      <EmptyState
        title="Wishlist amounts are hidden"
        subtitle="Show private amounts to view and manage purchases."
      >
        <PrimaryButton compact title="Show private amounts" onPress={() => void toggleHideAmounts()} />
      </EmptyState>
    );
  if (loadError)
    return (
      <EmptyState title="Couldn’t load your wishlist" subtitle={loadError}>
        <PrimaryButton compact title="Retry" onPress={() => void reload()} />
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
      {active.length > 0 && filter !== 'purchased' && filter !== 'removed' && (
        <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={[balance.card, s.hero]}>
          <View style={s.line}>
            <Text style={balance.label}>Planned purchases</Text>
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
          <Text numberOfLines={1} adjustsFontSizeToFit style={balance.figure}>
            {money(total)}
          </Text>
          <Text style={s.caption}>
            {active.length} {active.length === 1 ? 'item' : 'items'} · {money(saved)} set aside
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
      <SolidFade key={filter}>
        {rows.length === 0 && (
          <EmptyState
            scene="wish"
            title={filter === 'all' ? 'What would you love to buy?' : 'No items here yet'}
            subtitle={
              filter === 'all'
                ? 'Save an idea now. Set money aside only when you’re ready.'
                : 'Your other wishes are under Active.'
            }
          >
            <PrimaryButton
              compact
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
              <Text style={s.heading}>{title}</Text>
              <View style={s.list}>
                {group.map((w, i) => {
                  const pot = w.account ? data.allocations.get(w.account) : undefined;
                  const left = Math.max(0, w.price - w.reserved);
                  const open = !w.purchase && !w.archived;
                  const passed = open && !!w.target && w.target < today;
                  // Offered only when its own account can cover the rest.
                  const canSetAside =
                    open &&
                    !!pot &&
                    left > 0 &&
                    !data.underfunded.has(w.id) &&
                    pot.balanceMinor - pot.reservedMinor >= left;
                  const info = w.purchase
                    ? w.bought
                      ? dayMonthYear(w.bought)
                      : 'Expense unavailable'
                    : w.archived
                      ? 'Reservation released'
                      : [
                          data.underfunded.has(w.id) ? 'Check account balance' : null,
                          passed ? 'Date passed, ' + dayMonthMaybeYear(w.target!) : null,
                          w.priority === 'high' ? 'High priority' : null,
                          w.account
                            ? canSetAside
                              ? money(left) + ' to go'
                              : money(w.reserved) + ' set aside'
                            : null,
                          w.target && !passed ? 'By ' + dayMonthYear(w.target) : null,
                          w.reminder && w.reminder >= today
                            ? w.reminder === today
                              ? 'Review today'
                              : 'Reminder ' + dayMonthYear(w.reminder)
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ');
                  return (
                    <View key={w.id} style={[s.row, i > 0 && s.divider]}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          'Open ' + w.name + ', ' + money(w.actual ?? w.price) + ', ' + info
                        }
                        style={withPressed(s.open)}
                        onPress={() => setSelected(w)}
                      >
                        <GoalRing
                          size={38}
                          color={theme.colors.slice.saved}
                          percent={
                            open && pot && !data.underfunded.has(w.id) ? (100 * w.reserved) / w.price : 0
                          }
                        >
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
                            size={15}
                          />
                        </GoalRing>
                        <View style={s.main}>
                          <Text numberOfLines={1} style={s.title}>
                            {w.name}
                          </Text>
                          {!!info && (
                            <Text
                              numberOfLines={2}
                              style={[s.detail, (passed || data.underfunded.has(w.id)) && s.flag]}
                            >
                              {info}
                            </Text>
                          )}
                        </View>
                        {!canSetAside && <Text style={s.value}>{money(w.actual ?? w.price)}</Text>}
                      </Pressable>
                      {canSetAside && (
                        <ScaleButton
                          accessibilityRole="button"
                          accessibilityLabel={`Set aside ${money(left)} for ${w.name}`}
                          hitSlop={6}
                          onPress={() => void setAside(w)}
                          style={s.chip}
                        >
                          <Text style={s.chipText}>+ {money(left)}</Text>
                        </ScaleButton>
                      )}
                    </View>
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
    sort: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 6 },
    page: { marginHorizontal: 16, gap: 8 },
    loading: { margin: 20 },
    hero: { marginHorizontal: 0, gap: 2 },
    caption: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: homeInk.secondary },
    section: { gap: 6, marginBottom: 12 },
    heading: { fontFamily: theme.font.bodyBold, fontSize: 13, color: homeInk.secondary, marginLeft: 2 },
    list: { borderRadius: 14, backgroundColor: theme.colors.home.surface, paddingHorizontal: 10 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 54 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: homeInk.divider },
    open: {
      flex: 1,
      minWidth: 0,
      minHeight: 54,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 6,
    },
    main: { flex: 1, minWidth: 0 },
    line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    title: { fontFamily: theme.font.bodyMedium, fontSize: 13, lineHeight: 18, color: homeInk.text },
    value: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    detail: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 16, color: homeInk.secondary },
    flag: { fontFamily: theme.font.bodyMedium, color: theme.colors.warnInk },
    chip: {
      minHeight: 34,
      justifyContent: 'center',
      paddingHorizontal: 11,
      borderRadius: theme.radius.pill,
      backgroundColor: homeInk.chip,
    },
    chipText: {
      fontFamily: theme.font.bodyBold,
      fontSize: 12,
      color: homeInk.link,
      fontVariant: ['tabular-nums'],
    },
  })
);
