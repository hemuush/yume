/** The choices and note are settings, so they are kept and a backup carries them. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';
import { CREATE_TABLES_SQL } from '../schema';
import { getFamilySheetPrefs, saveFamilySheetPrefs } from './familySheet';
import { DEFAULT_FAMILY_SHEET } from '@/lib/familySheet';

const mockDb = createRealDataTestDb();
jest.mock('../client', () => ({ getDb: async () => mockDb }));

it('starts with the defaults and keeps what is saved', async () => {
  await mockDb.execAsync(CREATE_TABLES_SQL);
  expect(await getFamilySheetPrefs()).toEqual(DEFAULT_FAMILY_SHEET);
  const next = { ...DEFAULT_FAMILY_SHEET, amounts: false, note: 'Blue file' };
  await saveFamilySheetPrefs(next);
  await saveFamilySheetPrefs(next);
  expect(await getFamilySheetPrefs()).toEqual(next);
});
