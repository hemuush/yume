import { useConfirmClose } from '@/hooks/useConfirmClose';
import { FormError } from '@/components/FormError';
import { wishStyles as s } from './wish.styles';
import { WishConfirmNote, WishDetails, WishSummary, type WishPage } from './WishPages';
import { AllocationPreview } from './AllocationPreview';
import { ExpensePicker } from './ExpensePicker';
import { WishBuyForm } from './WishBuyForm';
import { WishEditForm } from './WishEditForm';
import { draftOf, heldOf, parsePrice, purchaseOf, purchasePlan } from './wishForms';
import { SolidFade } from '@/components/SolidFade';
import { getNotificationPrefs } from '@/db/settings';
import {
  getNotificationDeliveryStatus,
  requestNotificationPermission,
  rebuildFailed,
} from '@/lib/notifications';
import { showAlert } from '@/components/AppDialog';
import { useState } from 'react';
import { View, Keyboard } from 'react-native';
import { Text } from '@/components/Text';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { modalFooterStyles as f } from '@/constants/theme';
import {
  MatchingExpense,
  saveWish,
  buyWish,
  changeWishState,
  type PurchaseMatch,
  type Wish,
} from '@/db/wishlist';
import { useSheetMutation } from '@/hooks/useSheetMutation';
import { useToday } from '@/hooks/useToday';
import { dayMonthYear } from '@/lib/dateLabels';
import { formatMoneyExact as money } from '@/lib/money';
import type { WishData } from './wishlistData';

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
  delete: 'Delete for good',
  restore: 'Restore wish',
  unlink: 'Unlink expense',
};
async function checkReminder() {
  const prefs = await getNotificationPrefs();
  if (!prefs.morningEnabled && !prefs.eveningEnabled)
    throw new Error('Enable a morning or evening time in Notifications, or turn off this reminder.');
  const status = await getNotificationDeliveryStatus();
  if (status.channelBlocked || (!status.permitted && !(await requestNotificationPermission())))
    throw new Error('Allow Yume notifications on your phone or turn off this reminder.');
}

export function WishSheet({ item, data, close, onChanged, shared }: Props) {
  const [page, setPage] = useState<WishPage>(item ? 'details' : 'edit');
  const today = useToday();
  const [draft, setDraft] = useState(() => draftOf(item, shared));
  const [purchase, setPurchase] = useState(() => purchaseOf(item, data, today));
  const source = data.accounts.find((a) => a.id === item?.account);
  const [match, setMatch] = useState<PurchaseMatch>();
  const { run, pending, saved, error, setError } = useSheetMutation();
  const plan = purchasePlan(purchase, data, item);
  const [duplicate, setDuplicate] = useState<{ key: string; match: PurchaseMatch }>();
  const key = JSON.stringify(purchase);
  const similar = page === 'buy' && duplicate?.key === key ? duplicate.match : null;
  const [reviewing, setReviewing] = useState(false);
  const backLabel =
    item && page !== 'details' ? (reviewing ? 'Back to purchase' : 'Back to details') : undefined;
  function goBack() {
    setPage(reviewing ? 'buy' : 'details');
    setReviewing(false);
    setMatch(undefined);
    setError(null);
  }
  const entered = JSON.stringify([draft, purchase]);
  const [openedWith] = useState(entered);
  const askThenClose = useConfirmClose(() => !saved && entered !== openedWith, close);
  const submit = () => {
    Keyboard.dismiss();
    void run(
      async () => {
        if (page === 'edit') {
          if (draft.reminder && draft.reminder !== item?.reminder) await checkReminder();
          await saveWish({ ...draft, price: parsePrice(draft.price), reserved: heldOf(draft) }, item);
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
                    amount: plan.paid,
                    date: purchase.date,
                    account: purchase.payer,
                    category: purchase.category ?? '',
                    transfer: plan.moving,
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
        if ((item?.reminder || draft.reminder) && rebuildFailed())
          showAlert(
            'Changes saved',
            'Your phone couldn’t refresh reminders. Check Notifications in Settings.'
          );
      }
    );
  };
  const confirmLabel =
    page === 'edit'
      ? item
        ? 'Save changes'
        : 'Add to wishlist'
      : page === 'buy'
        ? plan.moving
          ? 'Record transfer and expense'
          : 'Save expense'
        : page === 'link'
          ? 'Link selected expense'
          : titles[page];
  return (
    <ModalSheet
      visible
      title={item ? titles[page] : 'New wish'}
      dismissible={!pending}
      backLabel={backLabel}
      onClose={backLabel ? goBack : askThenClose}
      footer={
        <View style={f.footerCol}>
          <FormError message={error} />
          {similar && (
            <PrimaryButton
              compact
              variant="secondary"
              title="Review existing expense"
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
              disabled={pending || saved || (page === 'link' && !match) || (page === 'buy' && !plan.ready)}
            />
          )}
        </View>
      }
    >
      <SolidFade key={page} pointerEvents={pending || saved ? 'none' : 'auto'}>
        {item && page !== 'edit' && (
          <WishSummary item={item} sourceName={source?.name} underfunded={data.underfunded.has(item.id)} />
        )}
        {page === 'details' && item && (
          <WishDetails item={item} today={today} onPage={setPage} onError={setError} />
        )}
        {page === 'edit' && (
          <WishEditForm
            item={item}
            data={data}
            today={today}
            draft={draft}
            onChange={(patch) => setDraft((now) => ({ ...now, ...patch }))}
          />
        )}
        {page === 'buy' && item && (
          <WishBuyForm
            item={item}
            data={data}
            today={today}
            purchase={purchase}
            plan={plan}
            onChange={(patch) => setPurchase((now) => ({ ...now, ...patch }))}
          />
        )}
        {(page === 'link' || page === 'remove') && !!item?.account && !!item.reserved && (
          <AllocationPreview
            allocations={data.allocations}
            id={item.account}
            item={item}
            proposed={0}
            releasing={source?.name ?? 'previous account'}
          />
        )}
        {page === 'link' && (
          <>
            {/* The picked one is named here too: it can be on a page of the list that is not open. */}
            <Text style={s.hint}>
              {match
                ? `Picked · ${match.label} · ${money(match.amount)} · ${dayMonthYear(match.date)} · ${match.account}`
                : 'Pick the expense you already recorded.'}
            </Text>
            <ExpensePicker selected={match} onPick={setMatch} />
          </>
        )}
        <WishConfirmNote page={page} />
      </SolidFade>
    </ModalSheet>
  );
}
