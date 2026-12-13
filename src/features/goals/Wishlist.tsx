import { listAccountAllocations } from '@/db/goalReservations';
import { WishOrder } from './WishOrder';
import { useToday } from '@/features/budgets/useToday';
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
import { SolidFade } from '@/components/SolidFade';
import { theme } from '@/constants/theme';
import { listAccounts, listCategories } from '@/db/ledger';
import { getDefaultCurrency } from '@/db/settings';
import { listWishes, type Wish } from '@/db/wishlist';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { dayMonthYear } from '@/lib/dateLabels';
import { formatMoneyExact as money } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { usePrivacy } from '@/theme/PrivacyContext';
import { homeInk } from '@/features/home/homeInk';
import { WishSheet } from './WishSheet';

async function readWishlist() {
  const [items, accounts, categories, currency, allocations] = await Promise.all([
    listWishes(),
    listAccounts(),
    listCategories(),
    getDefaultCurrency(),
    listAccountAllocations(),
  ]);
  return {
    items,
    allocations: new Map(
      accounts.map((a) => [
        a.id,
        { balanceMinor: a.currentBalanceMinor, reservedMinor: 0, ...allocations.get(a.id) },
      ])
    ),
    underfunded: new Set(
      items
        .filter(
          (w) =>
            w.account &&
            w.reserved > 0 &&
            !accounts.some(
              (a) => a.id === w.account && !a.archived && a.currentBalanceMinor >= w.accountReserved
            )
        )
        .map((w) => w.id)
    ),
    accounts: accounts.filter((a) => !a.archived && a.currency === currency),
    categories: categories.filter((c) => !c.archived && c.kind === 'expense'),
  };
}
export type WishData = Awaited<ReturnType<typeof readWishlist>>;
type Filter = 'all' | 'ready' | 'purchased' | 'removed';
function status(item: Wish, underfunded: Set<string>) {
  if (item.archived) return 'removed';
  if (item.purchase) return 'purchased';
  if (underfunded.has(item.id)) return 'saving';
  if (item.reserved >= item.price) return 'ready';
  return item.account ? 'saving' : 'idea';
}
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
  const request = useRef(0);
  const load = useCallback(async () => {
    const current = ++request.current;
    const fresh = await readWishlist();
    if (current === request.current) setData(fresh);
  }, []);
  const { reload, loadError } = useScreenLoad(load);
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
  if (!data) return <Text style={s.loading}>Loading wishlist...</Text>;
  const { items, accounts } = data;
  const active = items.filter((w) => !w.purchase && !w.archived);
  const canArrange =
    new Set(active.map((w) => w.priority + ':' + status(w, data.underfunded))).size < active.length;
  if (ordering && !adding)
    return (
      <WishOrder
        items={sections.flatMap(([kind]) => active.filter((w) => status(w, data.underfunded) === kind))}
        group={(w) => status(w, data.underfunded)}
        onDrag={onDrag}
        cancel={() => setOrdering(false)}
        saved={async () => {
          setOrdering(false);
          await reload();
        }}
      />
    );
  const total = active.reduce((sum, w) => sum + w.price, 0);
  const saved = active.reduce((sum, w) => sum + w.reserved, 0);
  const rows = filter === 'all' ? active : items.filter((w) => status(w, data.underfunded) === filter);
  const close = () => {
    setSelected(null);
    closeAdd();
  };
  return (
    <View style={s.page}>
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
            {active.length} {active.length === 1 ? 'item' : 'items'} · {money(saved)} set aside
          </Text>
          {saved > 0 && <LimitMeter tone="ok" animKey="wishlist-total" pct={(100 * saved) / total} />}
        </LinearGradient>
      )}
      {items.length > 0 && (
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
          const group = rows.filter((w) => status(w, data.underfunded) === kind);
          if (!group.length) return null;
          return (
            <View key={kind} style={s.section}>
              <Text style={s.heading}>{title}</Text>
              <View style={s.list}>
                {group.map((w, i) => {
                  const account = accounts.find((a) => a.id === w.account);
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
                      accessibilityLabel={'Open ' + w.name + ', ' + money(w.actual ?? w.price) + ', ' + info}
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
                        {account && (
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
    page: { marginHorizontal: 16, gap: 12 },
    loading: { margin: 20, color: theme.colors.textSecondary },
    hero: { borderRadius: 26, padding: 18, gap: 7, ...theme.shadow.card },
    caption: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    total: {
      fontFamily: theme.font.bodyBold,
      fontSize: 32,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    section: { gap: 8, marginBottom: 16 },
    heading: { fontFamily: theme.font.bodyBold, fontSize: 14, color: theme.colors.textSecondary },
    list: { borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface, paddingHorizontal: 12 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, minHeight: 64 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    badge: {
      height: 36,
      width: 36,
      borderRadius: 18,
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
