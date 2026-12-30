import { listAccounts } from './accounts';
import { getCardCycle, tracksCardCycle, type AccountCardCycle } from './cardBill';
import { toLocalIsoDate } from '@/lib/date';
import { cachedRead } from './readCache';

/**
 * Cycle for each card with a statement day and bill due day, derived from its entries: owed at statement-day
 * end, paid into it since, and spent on it since.
 */
export { getCardCycle, type AccountCardCycle };

/** Every tracked card's cycle, for Plan's Coming up and Home's Needs you. */
export function listCardCycles(today: string = toLocalIsoDate(new Date())): Promise<AccountCardCycle[]> {
  // Home, its Needs you list and Plan all ask for today's; computed once per change.
  return cachedRead(`cardCycles:${today}`, async () => {
    const cards = (await listAccounts()).filter(tracksCardCycle);
    const cycles = await Promise.all(cards.map((c) => getCardCycle(c, today)));
    return cycles.filter((c): c is AccountCardCycle => c != null);
  });
}
