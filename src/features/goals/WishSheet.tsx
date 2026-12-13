import Animated from 'react-native-reanimated';
import { CONTENT_ENTER } from '@/lib/animation';
import { getNotificationPrefs } from '@/db/settings';
import {
  getNotificationDeliveryStatus,
  requestNotificationPermission,
  rebuildFailed,
} from '@/lib/notifications';
import { showAlert } from '@/components/AppDialog';
import { validProductUrl } from '@/lib/productLink';
import { useState, useEffect, useRef } from 'react';
import { View, Linking, StyleSheet, Keyboard, type TextInputInstance } from 'react-native';
import { Text } from '@/components/Text';
import { Chip } from '@/components/Chip';
import { ChoiceRow } from '@/components/ChoiceRow';
import { FormInput } from '@/components/FormInput';
import { AmountField } from '@/components/AmountField';
import { DateField } from '@/components/DateField';
import { CategoryPicker } from '@/components/CategoryPicker';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScaleButton } from '@/components/ScaleButton';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { theme, modalFooterStyles as f } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { getGoalReservationSummary } from '@/db/goalReservations';
import {
  MatchingExpense,
  wishPrices,
  saveWish,
  buyWish,
  changeWishState,
  purchaseMatches,
  type PurchaseMatch,
  type Wish,
  type WishDraft,
} from '@/db/wishlist';
import { useSheetMutation } from '@/hooks/useSheetMutation';
import { useToday } from '@/features/budgets/useToday';
import { addMonthsToIsoDate, addDaysToIsoDate } from '@/lib/date';
import { dayMonthYear } from '@/lib/dateLabels';
import { toMinor, formatMoneyExact as money } from '@/lib/money';
import { errorMessage } from '@/lib/errorMessage';
import { goalPlan } from './goalPlan';
import type { WishData } from './Wishlist';

type Page = 'details' | 'edit' | 'buy' | 'link' | 'remove' | 'restore' | 'unlink' | 'delete';
type Props = {
  shared?: { url: string; name: string } | null;
  item?: Wish;
  data: WishData;
  close: () => void;
  onChanged: (filter: 'all' | 'purchased' | 'removed') => Promise<void>;
};
const titles = {
  details: 'Wish details',
  edit: 'Edit wish',
  buy: 'Record purchase',
  link: 'Link an expense',
  remove: 'Remove wish',
  delete: 'Delete permanently',
  restore: 'Restore wish',
  unlink: 'Unlink expense',
};
const decimal = (n: number) => (n ? String(n / 100) : '');
function parse(value: string) {
  return /^\d+(\.\d{0,2})?$/.test(value.trim()) ? toMinor(Number(value)) : NaN;
}
function Available({ id, item }: { id: string; item?: Wish }) {
  const [info, setInfo] = useState('Checking available balance...');
  useEffect(() => {
    let live = true;
    getGoalReservationSummary(id)
      .then((r) => {
        if (!live) return;
        const own = item?.account === id ? item.reserved : 0;
        setInfo(
          r.shortfallMinor
            ? 'Reservations exceed this balance by ' + money(r.shortfallMinor) + '. Review or release funds.'
            : money(r.availableMinor + own) + ' available including this wish. No money moves.'
        );
      })
      .catch(() => {
        if (live) setInfo('Balance unavailable. Your allocation is checked when you save.');
      });
    return () => {
      live = false;
    };
  }, [id, item]);
  return <Text style={s.meta}>{info}</Text>;
}

function Prices({ item }: { item: Wish }) {
  const [prices, setPrices] = useState<Awaited<ReturnType<typeof wishPrices>>>();
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    let live = true;
    wishPrices(item.id)
      .then((rows) => {
        if (live) setPrices(rows);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [item.id]);
  if (failed) return <Text style={s.meta}>Could not load price history. Reopen this wish to retry.</Text>;
  if (!prices?.length) return null;
  const change = item.price - prices[prices.length - 1].price;
  return (
    <View style={s.panel}>
      <ScaleButton
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={[s.line, { minHeight: 44 }]}
      >
        <Text style={s.title}>Price history ({prices.length})</Text>
        <Text style={s.meta}>
          {expanded
            ? 'Hide'
            : change === 0
              ? 'Show'
              : money(Math.abs(change)) + (change < 0 ? ' lower' : ' higher')}
        </Text>
      </ScaleButton>
      {expanded && (
        <Animated.View entering={CONTENT_ENTER}>
          {prices.map((p, i) => (
            <View key={prices.length - i} style={s.line}>
              <Text style={s.meta}>{dayMonthYear(p.date)}</Text>
              <Text style={s.title}>{money(p.price)}</Text>
            </View>
          ))}
        </Animated.View>
      )}
    </View>
  );
}

async function checkReminder() {
  const prefs = await getNotificationPrefs();
  if (!prefs.morningEnabled && !prefs.eveningEnabled)
    throw new Error('Enable a morning or evening time in Notifications, or turn off this reminder.');
  const status = await getNotificationDeliveryStatus();
  if (status.channelBlocked || (!status.permitted && !(await requestNotificationPermission())))
    throw new Error('Allow Yume notifications on your phone or turn off this reminder.');
}

export function WishSheet({ item, data, close, onChanged, shared }: Props) {
  const [page, setPage] = useState<Page>(item ? 'details' : 'edit');
  const today = useToday();
  const [name, setName] = useState(item?.name ?? shared?.name ?? '');
  const [price, setPrice] = useState(decimal(item?.price ?? 0));
  const [priority, setPriority] = useState<WishDraft['priority']>(item?.priority ?? 'normal');
  const tomorrow = addDaysToIsoDate(today, 1);
  const [reminder, setReminder] = useState<string | null>(item?.reminder ?? null);
  const [target, setTarget] = useState(item?.target ?? null);
  const [note, setNote] = useState(item?.note ?? '');
  const [url, setUrl] = useState(item?.url ?? shared?.url ?? '');
  const [account, setAccount] = useState(item?.account ?? null);
  const [reserved, setReserved] = useState(decimal(item?.reserved ?? 0));
  const priceInput = useRef<TextInputInstance>(null);
  const noteInput = useRef<TextInputInstance>(null);
  const [wishCategory, setWishCategory] = useState(item?.category ?? null);
  const [purchaseCategory, setPurchaseCategory] = useState(item?.category ?? null);
  const category = page === 'buy' ? purchaseCategory : wishCategory;
  const setCategory = page === 'buy' ? setPurchaseCategory : setWishCategory;
  const [showCats, setShowCats] = useState(false);
  const [options, setOptions] = useState(
    !!(note || url || reminder || target || category || priority !== 'normal')
  );
  const source = data.accounts.find((a) => a.id === item?.account);
  const payers = data.accounts.filter((a) => a.type !== 'savings');
  const [payer, setPayer] = useState(
    payers.find((a) => a.id === item?.account)?.id ?? (payers.length === 1 ? payers[0].id : '')
  );
  const [actual, setActual] = useState(price);
  const [transfer, setTransfer] = useState(false);
  const [date, setDate] = useState(today);
  const [match, setMatch] = useState<PurchaseMatch>();
  const { run, pending, saved, error, setError } = useSheetMutation();
  const priceMinor = parse(price);
  const held = account && reserved ? parse(reserved) : 0;
  const paid = parse(actual);
  const canMove =
    !!item?.reserved &&
    source?.type === 'savings' &&
    !!payer &&
    payers.some((a) => a.id === payer && a.type !== 'credit_card');
  const planned = goalPlan(
    {
      currentAmountMinor: held || 0,
      targetAmountMinor: priceMinor || 0,
      targetDate: target,
      createdAt: today,
    },
    today
  );
  const categoryName = data.categories.find((c) => c.id === category)?.name;
  const [duplicate, setDuplicate] = useState<{ key: string; match: PurchaseMatch }>();
  const key = JSON.stringify([payer, paid, date, category, transfer]);
  const similar = page === 'buy' && duplicate?.key === key ? duplicate.match : null;
  const [reviewing, setReviewing] = useState(false);
  const backLabel =
    item && page !== 'details' ? (reviewing ? 'Back to purchase' : 'Back to details') : undefined;
  function goBack() {
    setPage(reviewing ? 'buy' : 'details');
    setShowCats(false);
    setReviewing(false);
    setMatch(undefined);
    setError(null);
  }
  const submit = () => {
    Keyboard.dismiss();
    void run(
      async () => {
        if (page === 'edit') {
          if (reminder && reminder !== item?.reminder) await checkReminder();
          await saveWish(
            {
              name,
              price: priceMinor,
              target,
              reminder,
              priority,
              account,
              reserved: held,
              note,
              url,
              category,
            },
            item
          );
          return 'all' as const;
        }
        if (!item) throw new Error('Reopen this wish.');
        if (page === 'buy' || page === 'link') {
          if (page === 'link' && !match) throw new Error('Select the original expense.');
          try {
            await buyWish(
              item,
              page === 'link' && match
                ? { existing: match }
                : {
                    amount: paid,
                    date,
                    account: payer,
                    category: category ?? '',
                    transfer: canMove && transfer,
                    confirmedId: similar?.id,
                  }
            );
          } catch (e) {
            if (e instanceof MatchingExpense) setDuplicate({ key, match: e.match });
            throw e;
          }
          return 'purchased' as const;
        }
        if (page === 'details') throw new Error('Choose an action.');
        await changeWishState(item, page);
        return page === 'remove'
          ? ('removed' as const)
          : page === 'restore' && item.purchase
            ? ('purchased' as const)
            : ('all' as const);
      },
      async (next) => {
        await onChanged(next);
        if ((item?.reminder || reminder) && rebuildFailed())
          showAlert(
            'Changes saved',
            'Your phone could not refresh reminders. Check Notifications in Settings.'
          );
      }
    );
  };
  const categoryField = (
    <>
      <PrimaryButton
        compact
        variant="secondary"
        title={categoryName ?? (page === 'buy' ? 'Choose expense category' : 'Choose category (optional)')}
        onPress={() => {
          Keyboard.dismiss();
          setShowCats(!showCats);
        }}
      />
      {page === 'edit' && category && (
        <Chip
          label="Clear category"
          active={false}
          onPress={() => {
            setCategory(null);
            setShowCats(false);
          }}
        />
      )}
      {showCats && (
        <CategoryPicker
          categories={data.categories}
          variant="medal"
          compact
          searchable
          selectedId={category}
          onSelect={(id) => {
            Keyboard.dismiss();
            setCategory(id);
            setShowCats(false);
          }}
        />
      )}
    </>
  );
  const confirmLabel =
    page === 'edit'
      ? item
        ? 'Save changes'
        : 'Add to wishlist'
      : page === 'buy'
        ? canMove && transfer
          ? 'Record transfer and expense'
          : 'Save expense'
        : page === 'link'
          ? 'Link selected expense'
          : titles[page];
  return (
    <ModalSheet
      visible
      title={item ? titles[page] : 'Add a wish'}
      dismissible={!pending}
      backLabel={backLabel}
      onClose={backLabel ? goBack : close}
      footer={
        <View style={f.footerCol}>
          {!!error && <Text style={s.error}>{error}</Text>}
          {similar && (
            <PrimaryButton
              compact
              variant="secondary"
              title={'Review existing expense'}
              disabled={pending}
              onPress={() => {
                setReviewing(true);
                setMatch(similar);
                setPage('link');
                setError(null);
              }}
            />
          )}
          {page === 'details' && item ? (
            <PrimaryButton
              title={item.archived ? 'Restore wish' : item.purchase ? 'Unlink expense' : 'Record purchase'}
              onPress={() => setPage(item.archived ? 'restore' : item.purchase ? 'unlink' : 'buy')}
            />
          ) : (
            <PrimaryButton
              variant={page === 'delete' ? 'danger' : 'primary'}
              title={similar ? 'Record a separate purchase' : confirmLabel}
              loading={pending}
              onPress={submit}
              disabled={
                pending ||
                saved ||
                (page === 'link' && !match) ||
                (page === 'buy' && (!payer || !categoryName || !(paid > 0)))
              }
            />
          )}
        </View>
      }
    >
      <Animated.View
        key={page}
        entering={CONTENT_ENTER}
        style={s.body}
        pointerEvents={pending || saved ? 'none' : 'auto'}
      >
        {item && page !== 'edit' && (
          <View style={s.panel}>
            <Text style={s.title}>{item.name}</Text>
            <Text style={s.price}>{money(item.actual ?? item.price)}</Text>
            <Text style={s.meta}>
              {item.purchase
                ? item.bought
                  ? 'Paid from ' +
                    item.paidFrom +
                    ' on ' +
                    dayMonthYear(item.bought) +
                    ' · planned ' +
                    money(item.price)
                  : 'Linked expense unavailable. Restore it in Activity or unlink this wish.'
                : item.archived
                  ? 'Removed · no funds held'
                  : item.account
                    ? money(item.reserved) +
                      ' reserved in ' +
                      (source?.name ?? 'an archived account') +
                      ' · ' +
                      money(item.price - item.reserved) +
                      ' remaining'
                    : 'No money set aside'}
            </Text>
            {data.underfunded.has(item.id) && (
              <Text style={s.error}>
                This account is unavailable or no longer covers all reservations. Review it before buying.
              </Text>
            )}
            {item.target && <Text style={s.meta}>Target · {dayMonthYear(item.target)}</Text>}
          </View>
        )}
        {page === 'details' && item && (
          <>
            {item.reminder && item.reminder >= today && (
              <Text style={s.meta}>Reminder · {dayMonthYear(item.reminder)}</Text>
            )}
            <Prices item={item} />
            {!!item.note && <Text style={s.meta}>{item.note}</Text>}
            {!!item.url && (
              <PrimaryButton
                compact
                variant="secondary"
                title="Open product link"
                onPress={() => {
                  if (validProductUrl(item.url))
                    void Linking.openURL(item.url).catch(() => setError('Could not open this link.'));
                }}
              />
            )}
            {item.archived && (
              <PrimaryButton
                compact
                variant="secondary"
                title="Delete permanently"
                onPress={() => setPage('delete')}
              />
            )}
            {!item.archived && (
              <>
                {!item.purchase && (
                  <>
                    <PrimaryButton
                      variant="secondary"
                      title="Edit or set money aside"
                      onPress={() => setPage('edit')}
                    />
                    <PrimaryButton
                      compact
                      variant="secondary"
                      title="Already bought? Link an expense"
                      onPress={() => setPage('link')}
                    />
                  </>
                )}
                <PrimaryButton
                  compact
                  variant="secondary"
                  title="Remove wish"
                  onPress={() => setPage('remove')}
                />
              </>
            )}
          </>
        )}
        {page === 'edit' && (
          <>
            <FormInput
              label="Item name"
              returnKeyType="next"
              onSubmitEditing={() => priceInput.current?.focus()}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Noise-cancelling headphones"
              maxLength={80}
            />
            <AmountField
              ref={priceInput}
              label="Expected price"
              value={price}
              onChangeText={setPrice}
              placeholder="0"
            />
            <Text style={s.title}>Set aside from</Text>
            <View style={s.chips}>
              <Chip
                label="No account"
                active={!account}
                onPress={() => {
                  Keyboard.dismiss();
                  setAccount(null);
                  setReserved('');
                }}
              />
              {data.accounts
                .filter((a) => a.type !== 'credit_card' && !a.investment)
                .map((a) => (
                  <Chip
                    key={a.id}
                    active={account === a.id}
                    label={a.name}
                    onPress={() => {
                      Keyboard.dismiss();
                      setAccount(a.id);
                    }}
                  />
                ))}
            </View>
            {account ? (
              <>
                <Available key={account} id={account} item={item} />
                <AmountField
                  label="Total to keep reserved"
                  value={reserved}
                  onChangeText={setReserved}
                  placeholder="0"
                />
                {item?.reserved && item.account !== account ? (
                  <Text style={s.meta}>
                    Changing accounts releases the old reservation. It does not transfer cash.
                  </Text>
                ) : null}
              </>
            ) : (
              <Text style={s.meta}>
                {item?.reserved
                  ? 'Saving will release ' + money(item.reserved) + ' without moving money.'
                  : 'Save just the idea. You can reserve money later.'}
              </Text>
            )}
            {held > 0 && priceMinor > 0 && (
              <Text style={s.title}>
                {held > priceMinor
                  ? 'Reduce the reservation to the new price.'
                  : money(priceMinor - held) + ' remaining'}
              </Text>
            )}
            <PrimaryButton
              compact
              variant="secondary"
              title={options ? 'Hide optional details' : 'Priority, reminders, category and link'}
              onPress={() => {
                Keyboard.dismiss();
                setShowCats(false);
                setOptions(!options);
              }}
            />
            {options && (
              <>
                <ChoiceRow<WishDraft['priority']>
                  label="Priority"
                  options={[
                    { value: 'high', label: 'High' },
                    { value: 'normal', label: 'Normal' },
                    { value: 'later', label: 'Later' },
                  ]}
                  value={priority}
                  onChange={setPriority}
                />
                <View style={s.line}>
                  <Text style={s.title}>Buy by a date</Text>
                  <ToggleSwitch
                    accessibilityLabel="Buy by a date"
                    value={!!target}
                    onChange={(on) => setTarget(on ? addMonthsToIsoDate(today, 1) : null)}
                  />
                </View>
                {target && <DateField label="Buy by" value={target} onChange={setTarget} />}
                {!!planned.perMonthMinor && (
                  <Text style={s.meta}>{money(planned.perMonthMinor)} a month to reach this price</Text>
                )}
                <View style={s.line}>
                  <Text style={s.title}>Remind me to review</Text>
                  <ToggleSwitch
                    accessibilityLabel="Wishlist reminder"
                    value={!!reminder}
                    onChange={(on) =>
                      setReminder(
                        on ? (target && target >= tomorrow ? target : addDaysToIsoDate(today, 7)) : null
                      )
                    }
                  />
                </View>
                {reminder && (
                  <>
                    <DateField
                      label="Reminder date"
                      value={reminder}
                      minDate={tomorrow}
                      onChange={setReminder}
                    />
                    <Text style={s.meta}>
                      {reminder < today
                        ? 'This reminder has passed. Choose a new date.'
                        : 'Uses your first enabled notification time. Item names and prices stay private.'}
                    </Text>
                  </>
                )}
                {categoryField}
                <FormInput
                  label="Product link"
                  keyboardType="url"
                  returnKeyType="next"
                  onSubmitEditing={() => noteInput.current?.focus()}
                  placeholder="https://"
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={2048}
                  value={url}
                  onChangeText={setUrl}
                />
                <FormInput
                  ref={noteInput}
                  label="Note"
                  returnKeyType="done"
                  placeholder="Size, colour or model"
                  value={note}
                  onChangeText={setNote}
                  maxLength={240}
                />
              </>
            )}
          </>
        )}
        {page === 'buy' && item && (
          <>
            <AmountField label="Actual price" value={actual} onChangeText={setActual} />
            {paid > 0 && paid !== item.price && (
              <Text style={s.meta}>
                {money(Math.abs(item.price - paid))} {paid < item.price ? 'below' : 'above'} your planned
                price
              </Text>
            )}
            <Text style={s.title}>Paid from</Text>
            <View style={s.chips}>
              {payers.map((a) => (
                <Chip
                  key={a.id}
                  label={a.name}
                  active={a.id === payer}
                  onPress={() => {
                    Keyboard.dismiss();
                    setPayer(a.id);
                    setTransfer(false);
                  }}
                />
              ))}
            </View>
            {!payers.length && (
              <Text style={s.error}>
                Add a bank, wallet, cash or card account before recording a purchase.
              </Text>
            )}
            {categoryField}
            <DateField label="Purchase date" value={date} onChange={setDate} maxDate={today} />
            {canMove && paid > 0 && (
              <View style={s.line}>
                <Text style={s.title}>
                  Also record {money(Math.min(item.reserved, paid))} transferred from {source?.name}
                </Text>
                <ToggleSwitch
                  accessibilityLabel="Record savings transfer"
                  value={transfer}
                  onChange={setTransfer}
                />
              </View>
            )}
            <Text style={s.meta}>
              This records one expense
              {item.reserved ? ' and releases ' + money(item.reserved) + ' reserved for this wish' : ''}.{' '}
              {canMove ? 'Only include the transfer if it happened and is not already recorded.' : ''}
            </Text>
          </>
        )}
        {page === 'link' && (
          <>
            <Text style={s.meta}>
              Select the original expense. Linking releases the reservation without creating another payment.
            </Text>
            {match && (
              <Text style={s.title}>
                {match.label} · {money(match.amount)} · {dayMonthYear(match.date)} · {match.account}
              </Text>
            )}
            <ExpensePicker selected={match} onPick={setMatch} />
          </>
        )}
        {page === 'delete' && (
          <Text style={s.meta}>
            Delete this wish and its price history? This cannot be undone. Expenses and transfers stay in
            Activity.
          </Text>
        )}
        {page === 'remove' && (
          <Text style={s.meta}>
            Release reserved money and move this item to Removed. Any recorded expense stays in Activity.
          </Text>
        )}
        {page === 'restore' && (
          <Text style={s.meta}>Restore the wish without reserving money or changing your accounts.</Text>
        )}
        {page === 'unlink' && (
          <Text style={s.meta}>
            Return this wish to Active. The original expense and any transfer stay in Activity. No money is
            reserved automatically.
          </Text>
        )}
      </Animated.View>
    </ModalSheet>
  );
}

function ExpensePicker({
  selected,
  onPick,
}: {
  selected?: PurchaseMatch;
  onPick: (m: PurchaseMatch) => void;
}) {
  const [rows, setRows] = useState<PurchaseMatch[]>([]);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    purchaseMatches(offset)
      .then((list) => {
        if (live) setRows((previous) => (offset ? [...previous, ...list] : list));
      })
      .catch((e) => {
        if (live) setError(errorMessage(e));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [offset, retry]);
  return (
    <>
      {rows.map((row) => (
        <ScaleButton
          key={row.id}
          accessibilityRole="radio"
          accessibilityState={{ checked: selected?.id === row.id }}
          onPress={() => onPick(row)}
          style={[s.match, selected?.id === row.id && s.panel]}
        >
          <Text style={s.title}>
            {row.label} · {money(row.amount)}
          </Text>
          <Text style={s.meta}>
            {dayMonthYear(row.date)} · {row.account}
          </Text>
        </ScaleButton>
      ))}
      {loading ? (
        <Text style={s.meta}>Loading expenses...</Text>
      ) : error ? (
        <PrimaryButton compact title="Retry" onPress={() => setRetry((n) => n + 1)} />
      ) : !rows.length ? (
        <Text style={s.meta}>No eligible standalone expenses found.</Text>
      ) : rows.length === offset + 30 ? (
        <PrimaryButton
          compact
          variant="secondary"
          title="Older expenses"
          onPress={() => setOffset((n) => n + 30)}
        />
      ) : null}
    </>
  );
}
const s = themedStyles(() =>
  StyleSheet.create({
    body: { gap: 14 },
    chips: { flexDirection: 'row', gap: 14, flexWrap: 'wrap', paddingVertical: 6 },
    title: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.textPrimary, flexShrink: 1 },
    meta: { fontFamily: theme.font.body, fontSize: 14, lineHeight: 20, color: theme.colors.textSecondary },
    price: { fontFamily: theme.font.bodyBold, fontSize: 27, color: theme.colors.textPrimary },
    panel: {
      padding: 14,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.home.selected,
      gap: 5,
    },
    line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    match: { padding: 12, borderRadius: theme.radius.md, backgroundColor: theme.colors.surfaceAlt, gap: 4 },
    error: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.expense },
  })
);
