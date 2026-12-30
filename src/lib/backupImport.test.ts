/** The picker's own copy of a chosen backup (the whole ledger in plain text) never outlives the read. */
const mockDelete = jest.fn();
const mockFile = { uri: '', content: '{}', size: 2 };
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: mockFile.uri }] })),
}));
jest.mock('expo-file-system', () => ({
  File: class {
    uri = mockFile.uri;
    size = mockFile.size;
    text = async () => mockFile.content;
    delete = mockDelete;
  },
}));
jest.mock('./appLock', () => ({ withoutRelock: (open: () => unknown) => open() }));
jest.mock('@/db/client', () => ({ getDb: jest.fn() }));

import { MAX_BACKUP_FILE_BYTES } from './backup';
import { pickSnapshot } from './backupImport';

const CACHED = 'file:///data/user/0/com.yume.app/cache/DocumentPicker/1b2c.json';

beforeEach(() => {
  mockDelete.mockReset();
  Object.assign(mockFile, { uri: CACHED, content: '{"formatVersion":8}', size: 19 });
});

it('deletes the picker’s cached copy once it is read', async () => {
  await expect(pickSnapshot()).resolves.toEqual({ formatVersion: 8 });
  expect(mockDelete).toHaveBeenCalledTimes(1);
});

it('deletes it too when the file is not a backup or is too large', async () => {
  mockFile.content = 'not json';
  await expect(pickSnapshot()).rejects.toThrow(/isn’t valid JSON/);
  mockFile.size = MAX_BACKUP_FILE_BYTES + 1;
  await expect(pickSnapshot()).rejects.toThrow(/far too large/);
  expect(mockDelete).toHaveBeenCalledTimes(2);
});

it('never deletes a file outside the picker’s cache, and a failed delete does not lose the backup', async () => {
  mockFile.uri = 'content://com.android.providers.downloads/document/7';
  await expect(pickSnapshot()).resolves.toEqual({ formatVersion: 8 });
  expect(mockDelete).not.toHaveBeenCalled();
  mockFile.uri = CACHED;
  mockDelete.mockImplementation(() => {
    throw new Error('busy');
  });
  await expect(pickSnapshot()).resolves.toEqual({ formatVersion: 8 });
});
