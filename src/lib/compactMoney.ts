import { getCachedCurrency } from '@/db/settings';
import { getCurrencySymbol } from '@/lib/money';

/** Currencies counted in lakhs and crores; every other one goes from thousands to millions. */
const LAKH_CURRENCIES = new Set(['INR', 'NPR']);

/** At most one decimal, and no "1.0". */
const short = (n: number) => n.toFixed(1).replace(/\.0$/, '');

/**
 * "₹850", "₹61k", "₹1.2L", "₹1.2Cr", or "$1.2M" outside India and Nepal (and "−₹4k" below zero): a figure small enough
 * to sit under a name or on a chart. `currency` defaults to the user's Settings choice, as in formatMoney.
 */
export function compactMoney(minor: number, currency: string = getCachedCurrency()): string {
  const major = Math.round(Math.abs(minor) / 100);
  // Less than half a unit below zero is "₹0", never "−₹0", as formatMoney has it.
  if (minor < 0 && major > 0) return `−${compactMoney(-minor, currency)}`;
  const sym = getCurrencySymbol(currency);
  if (major < 1000) return `${sym}${major}`;
  const lakhs = LAKH_CURRENCIES.has(currency);
  // Each step starts where the one before it would round up to it: 99,600 is a lakh, not "100k".
  if (major < (lakhs ? 99_500 : 999_500)) {
    const k = major / 1000;
    return `${sym}${k < 10 ? short(k) : Math.round(k)}k`;
  }
  if (!lakhs) return `${sym}${short(major / 1_000_000)}M`;
  if (major < 9_995_000) return `${sym}${short(major / 100_000)}L`;
  return `${sym}${short(major / 10_000_000)}Cr`;
}
