import { getDb } from '../client';
import { DEFAULT_CURRENCY, getCachedCurrency, readCurrencyCache, setCurrencyCache } from '../currencyCache';

const CURRENCY_KEY = 'default_currency';

export async function getDefaultCurrency(): Promise<string> {
  const cached = readCurrencyCache();
  if (cached) return cached;
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    CURRENCY_KEY,
  ]);
  setCurrencyCache(row?.value ?? DEFAULT_CURRENCY);
  return getCachedCurrency();
}

export async function setDefaultCurrency(code: string): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    const current = await tx.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
      CURRENCY_KEY,
    ]);
    if (code !== (current?.value ?? DEFAULT_CURRENCY)) {
      const owned = await tx.getFirstAsync<{ count: number }>(`SELECT
        (SELECT COUNT(*) FROM loans) + (SELECT COUNT(*) FROM savings_goals) +
        (SELECT COUNT(*) FROM person_ledger_entries) + (SELECT COUNT(*) FROM budgets) AS count`);
      if (owned && owned.count > 0)
        throw new Error(
          'The default currency can’t change while loans, goals, IOUs or budgets use it. Their amounts can’t be converted automatically.'
        );
    }
    await tx.runAsync(
      `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [CURRENCY_KEY, code]
    );
  });
  setCurrencyCache(code);
}

export const SUPPORTED_CURRENCIES = [
  { code: 'INR', label: 'Indian Rupee' },
  { code: 'USD', label: 'US Dollar' },
  { code: 'EUR', label: 'Euro' },
  { code: 'GBP', label: 'British Pound' },
  { code: 'AED', label: 'UAE Dirham' },
  { code: 'AUD', label: 'Australian Dollar' },
  { code: 'CAD', label: 'Canadian Dollar' },
  { code: 'SGD', label: 'Singapore Dollar' },
  { code: 'JPY', label: 'Japanese Yen' },
  { code: 'NPR', label: 'Nepalese Rupee' },
];
