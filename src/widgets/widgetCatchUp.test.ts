/**
 * A widget is drawn after the automatic entries that have come due are recorded, and two database connections (the app
 * and a widget update in another process) recording at the same moment never post one entry twice.
 */
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createRealDataTestDb, type AsyncDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
let mockCurrentDb: AsyncDb = mockTestDb;
jest.mock('@/db/client', () => ({ getDb: async () => mockCurrentDb }));
const mockRebuild = jest.fn(async () => true);
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: () => mockRebuild() }));
const mockRefresh = jest.fn();
jest.mock('./notifyWidgets', () => ({ refreshAllWidgets: () => mockRefresh() }));
const mockSeen: number[] = [];
jest.mock('./registry', () => ({
  isWidgetName: () => true,
  renderWidgetByName: async () => {
    const row = await mockTestDb.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM transactions');
    mockSeen.push(row!.n);
    return null;
  },
}));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, listAccounts } from '@/db/ledger';
import { getAlertQueue } from '@/db/settings';
import { createRecurringRule } from '@/db/recurring';
import { widgetTaskHandler } from './widgetTaskHandler';

const draw = (widgetAction = 'WIDGET_UPDATE') =>
  widgetTaskHandler({
    widgetInfo: { widgetName: 'Accounts' },
    widgetAction,
    renderWidget: () => {},
  } as unknown as Parameters<typeof widgetTaskHandler>[0]);

beforeAll(async () => {
  jest.useFakeTimers({
    now: new Date(2026, 11, 10, 12),
    doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'queueMicrotask', 'nextTick'],
  });
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  const bank = await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 100 });
  const cash = await createAccount({ name: 'Cash', type: 'cash', currency: 'INR', openingBalanceMinor: 0 });
  for (const postingMode of ['automatic', 'confirm'] as const)
    await createRecurringRule({
      type: 'transfer',
      accountId: bank.id,
      toAccountId: cash.id,
      amountMinor: 5000,
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2026-12-10',
      postingMode,
    });
});
afterAll(() => jest.useRealTimers());

it('records due automatic entries before drawing, then refreshes the rest once; confirm-first ones wait', async () => {
  mockRebuild.mockClear();
  await Promise.all([draw(), draw(), draw()]);
  expect(mockSeen).toEqual([1, 1, 1]);
  expect(mockRefresh).toHaveBeenCalledTimes(1);
  expect(mockRebuild).toHaveBeenCalled();

  mockRefresh.mockClear();
  await draw();
  expect(mockSeen.at(-1)).toBe(1);
  expect(mockRefresh).not.toHaveBeenCalled();
});

it('still draws when recording fails', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const before = mockSeen.length;
  mockCurrentDb = {
    ...mockTestDb,
    getAllAsync: async () => {
      throw new Error('database is locked');
    },
  };
  await draw();
  mockCurrentDb = mockTestDb;
  expect(mockSeen).toHaveLength(before + 1);
  warn.mockRestore();
});

it('takes the write lock before reading the rule, so a second connection cannot post the same entry', () => {
  const dir = mkdtempSync(join(tmpdir(), 'yume-two-'));
  const a = new Database(join(dir, 'y.db'));
  const b = new Database(join(dir, 'y.db'), { timeout: 0 });
  try {
    a.exec(
      "CREATE TABLE recurring_rules (id TEXT, next_run_date TEXT); INSERT INTO recurring_rules VALUES ('r','1')"
    );
    const lock = "UPDATE recurring_rules SET next_run_date = next_run_date WHERE id = 'r'";
    a.exec('BEGIN');
    a.exec(lock);
    b.exec('BEGIN');
    // The phone waits 5 seconds here (busy_timeout) instead of failing at once.
    expect(() => b.exec(lock)).toThrow(/locked/);
    a.exec("UPDATE recurring_rules SET next_run_date = '2'");
    a.exec('COMMIT');
    b.exec(lock);
    expect(b.prepare('SELECT next_run_date AS d FROM recurring_rules').get()).toEqual({ d: '2' });
    b.exec('ROLLBACK');
  } finally {
    a.close();
    b.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it('records nothing for a widget being removed', async () => {
  await mockTestDb.runAsync("UPDATE recurring_rules SET next_run_date = '2026-12-10'");
  const { n: before } = (await mockTestDb.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM transactions'
  ))!;
  await draw('WIDGET_DELETED');
  expect(await mockTestDb.getFirstAsync('SELECT COUNT(*) AS n FROM transactions')).toEqual({ n: before });
});

it('carries budgets into a new month before posting its first entry, so that entry is checked against them', async () => {
  jest.setSystemTime(new Date(2027, 0, 1, 0, 30));
  const [bank] = await listAccounts();
  const rent = await createCategory({ name: 'Rent', kind: 'expense' });
  await mockTestDb.runAsync('DELETE FROM recurring_rules');
  await mockTestDb.runAsync(
    "INSERT INTO budgets (id, category_id, period_month, limit_amount_minor, rollover) VALUES ('b', ?, '2026-12', 1000, 0)",
    [rent.id]
  );
  await createRecurringRule({
    type: 'expense',
    accountId: bank.id,
    categoryId: rent.id,
    amountMinor: 5000,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2027-01-01',
  });
  await draw();
  expect(await getAlertQueue()).toEqual([
    expect.objectContaining({ source: expect.objectContaining({ kind: 'budget', periodMonth: '2027-01' }) }),
  ]);
});
