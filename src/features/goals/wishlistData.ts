import { listAccountAllocations } from '@/db/goalReservations';
import { listAccounts, listCategories } from '@/db/ledger';
import { getDefaultCurrency } from '@/db/settings';
import { listWishes, type Wish } from '@/db/wishlist';

function status(item: Wish, underfunded: boolean) {
  if (item.archived) return 'removed';
  if (item.purchase) return 'purchased';
  if (underfunded) return 'saving';
  if (item.reserved >= item.price) return 'ready';
  return item.account ? 'saving' : 'idea';
}

export type WishRow = Wish & { status: ReturnType<typeof status> };

export async function readWishlist() {
  const [items, accounts, categories, currency, allocations] = await Promise.all([
    listWishes(),
    listAccounts(),
    listCategories(),
    getDefaultCurrency(),
    listAccountAllocations(),
  ]);
  const activeAccounts = accounts.filter((a) => !a.archived && a.currency === currency);
  const balances = new Map(
    activeAccounts.map((a) => [
      a.id,
      { balanceMinor: a.currentBalanceMinor, reservedMinor: 0, ...allocations.get(a.id) },
    ])
  );
  const shortages = new Map<string, number>();
  const underfunded = new Set<string>();
  const groups: Record<WishRow['status'], WishRow[]> = {
    ready: [],
    saving: [],
    idea: [],
    purchased: [],
    removed: [],
  };
  let total = 0,
    saved = 0;
  const priorities = new Set<string>();
  for (const wish of items) {
    if (wish.account && wish.reserved) {
      const account = balances.get(wish.account);
      if (!account || account.balanceMinor < account.reservedMinor) {
        underfunded.add(wish.id);
        if (account) shortages.set(wish.account, account.reservedMinor - account.balanceMinor);
      }
    }
    const kind = status(wish, underfunded.has(wish.id));
    groups[kind].push({ ...wish, status: kind });
    if (kind === 'removed' || kind === 'purchased') continue;
    total += wish.price;
    saved += wish.reserved;
    priorities.add(wish.priority + ':' + kind);
  }
  const active = [...groups.ready, ...groups.saving, ...groups.idea];
  return {
    hasItems: items.length > 0,
    groups,
    active,
    total,
    saved,
    canArrange: priorities.size < active.length,
    allocations: balances,
    shortfall: Array.from(shortages.values()).reduce((sum, gap) => sum + gap, 0),
    underfunded,
    accounts: activeAccounts,
    categories: categories.filter((c) => !c.archived && c.kind === 'expense'),
  };
}
export type WishData = Awaited<ReturnType<typeof readWishlist>>;
