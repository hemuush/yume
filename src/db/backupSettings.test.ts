import { createRealDataTestDb } from '@/test-support/realDataTestDb';
import { CREATE_TABLES_SQL } from './schema';
import {
  adoptBackupFolder,
  getLastLocalBackupAt,
  getLastLocalBackupResult,
  getLocalBackupFolderUri,
  resetBackupSettingsCache,
} from './backupSettings';
const mockDb = createRealDataTestDb();
jest.mock('./client', () => ({ getDb: async () => mockDb }));

it('keeps the prior folder, date and success record together when the last setting fails', async () => {
  await mockDb.execAsync(CREATE_TABLES_SQL);
  const date = '2026-01-02T00:00:00Z';
  await adoptBackupFolder('content://first', date, 400);
  const result = await getLastLocalBackupResult();
  expect(result).toMatchObject({ ok: true, sizeBytes: 400 });
  await mockDb.execAsync(
    "CREATE TRIGGER fail_status BEFORE UPDATE ON settings WHEN NEW.key='last_local_backup_result' BEGIN SELECT RAISE(ABORT,'full'); END;"
  );
  await expect(adoptBackupFolder('content://second', '2026-03-04T00:00:00Z', 500)).rejects.toThrow('full');
  const check = async () => {
    expect(await getLocalBackupFolderUri()).toBe('content://first');
    expect(await getLastLocalBackupAt()).toBe(date);
    expect(await getLastLocalBackupResult()).toEqual(result);
  };
  await check();
  resetBackupSettingsCache();
  await check();
});
