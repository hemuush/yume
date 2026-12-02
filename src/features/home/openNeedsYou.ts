import { router } from 'expo-router';
import { payCardRoute } from '@/lib/payCard';
import type { NeedsYouItem } from './needsYou';

/** Where a Needs you item leads: the same place from Home's card and from the bell's list. */
export function openNeedsYouItem(item: NeedsYouItem): void {
  if (item.action === 'loans') router.push('/loans');
  else if (item.action === 'budgets') router.push('/budgets');
  else if (item.action === 'reports') router.navigate('/reports');
  else if (item.action === 'tidy') router.push('/tidy-up');
  else if (item.action === 'recurring') router.push('/recurring');
  else if (item.action === 'payCard' && item.payCard)
    router.push(payCardRoute(item.payCard.accountId, item.payCard.amountMinor));
  else router.push('/backup');
}
