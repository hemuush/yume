/**
 * writeLocalBackupNow keeps one file per day: SAF createFileAsync never overwrites (Android appends "(1)"),
 * so without an explicit delete-then-create, repeated same-day backups piled up duplicate files.
 */
const mockFileInfo = jest.fn();
jest.mock('expo-file-system', () => ({
  File: class {
    private readonly uri: string;

    constructor(uri: string) {
      this.uri = uri;
    }

    info() {
      return mockFileInfo(this.uri);
    }
  },
}));
jest.mock('expo-file-system/legacy', () => ({
  StorageAccessFramework: {
    readDirectoryAsync: jest.fn(),
    createFileAsync: jest.fn(),
    writeAsStringAsync: jest.fn(),
    deleteAsync: jest.fn(),
    readAsStringAsync: jest.fn(),
    requestDirectoryPermissionsAsync: jest.fn(),
  },
}));
jest.mock('./backup', () => ({
  buildBackupSnapshot: jest.fn(async () => ({ formatVersion: 1, exportedAt: 'x', tables: {} })),
  isTooLargeForBackup: jest.fn((bytes: number) => bytes > 150 * 1024 * 1024),
  summarizeSnapshot: (s: any) => (s?.tables?.transactions ? { entries: s.tables.transactions.length } : null),
}));
jest.mock('./appLock', () => ({ withoutRelock: (fn: () => unknown) => fn() }));
jest.mock('@/db/settings', () => ({
  getLocalBackupFolderUri: jest.fn(),
  setLocalBackupFolderUri: jest.fn(),
  getLastLocalBackupAt: jest.fn(),
  setLastLocalBackupAt: jest.fn(async () => {}),
  getBackupFrequency: jest.fn(),
  BACKUP_FREQUENCY_MS: { weekly: 6.5 * 24 * 60 * 60 * 1000, monthly: 28 * 24 * 60 * 60 * 1000 },
  setLastLocalBackupResult: jest.fn(async () => {}),
}));

import { StorageAccessFramework } from 'expo-file-system/legacy';
import {
  writeLocalBackupNow,
  isLocalBackupDue,
  nextLocalBackupLabel,
  listLocalBackups,
  backupFileDate,
  runLocalBackupIfDue,
  queueLocalBackup,
  pickBackupFolder,
  readLocalBackup,
} from './localBackup';
import { toLocalIsoDate } from './date';

const readableBackup = JSON.stringify({
  exportedAt: '2025-01-01T00:00:00Z',
  tables: { transactions: [] },
});

beforeEach(() => {
  jest.mocked(StorageAccessFramework.writeAsStringAsync).mockImplementation(async (_uri, content) => {
    jest.mocked(StorageAccessFramework.readAsStringAsync).mockResolvedValueOnce(content);
  });
});

afterEach(() => {
  mockFileInfo.mockReset();
});

describe('isLocalBackupDue', () => {
  it('is due when the record of the last one is damaged, whatever the frequency', () => {
    for (const frequency of ['daily', 'weekly', 'monthly'] as const)
      expect(isLocalBackupDue('not a date', frequency, new Date())).toBe(true);
  });

  // Local times — the daily rule is about the phone's own calendar day.
  const at = (day: number, hour: number, minute = 0) => new Date(2026, 8, day, hour, minute);

  it('is due when there has never been a backup', () => {
    expect(isLocalBackupDue(null, 'daily', at(24, 9))).toBe(true);
  });

  it('runs daily backups once per calendar day, however few hours have passed', () => {
    // Yesterday afternoon's backup, opened this morning: a new day, so due.
    expect(isLocalBackupDue(at(23, 13, 53).toISOString(), 'daily', at(24, 9, 8))).toBe(true);
    // Just after midnight counts as the new day too.
    expect(isLocalBackupDue(at(24, 23, 58).toISOString(), 'daily', at(25, 0, 6))).toBe(true);
  });

  it('does not repeat a daily backup on the same day', () => {
    expect(isLocalBackupDue(at(24, 0, 5).toISOString(), 'daily', at(24, 23, 55))).toBe(false);
  });

  it('keeps weekly and monthly as elapsed-time windows', () => {
    expect(isLocalBackupDue(at(20, 9).toISOString(), 'weekly', at(26, 20))).toBe(false);
    expect(isLocalBackupDue(at(19, 9).toISOString(), 'weekly', at(26, 9))).toBe(true);
    expect(isLocalBackupDue(at(1, 9).toISOString(), 'monthly', at(28, 9))).toBe(false);
    expect(isLocalBackupDue(at(1, 9).toISOString(), 'monthly', at(29, 10))).toBe(true);
  });

  it('is due when the last backup is dated ahead of now, after a wrong clock is put right', () => {
    const ahead = new Date(2027, 8, 24, 9).toISOString();
    for (const frequency of ['daily', 'weekly', 'monthly'] as const) {
      expect(isLocalBackupDue(ahead, frequency, at(24, 9))).toBe(true);
    }
  });
});

describe('nextLocalBackupLabel', () => {
  const at = (day: number, hour: number) => new Date(2026, 8, day, hour);

  it('says nothing before the first backup', () => {
    expect(nextLocalBackupLabel(null, 'daily', at(24, 9))).toBeNull();
  });

  it('says tomorrow for a daily backup already made today', () => {
    expect(nextLocalBackupLabel(at(24, 8).toISOString(), 'daily', at(24, 20))).toBe(
      'Backs up when you open Yume tomorrow'
    );
  });

  it('says the backup runs on the next open once one is due', () => {
    expect(nextLocalBackupLabel(at(23, 8).toISOString(), 'daily', at(24, 9))).toBe(
      'Next backup when you open Yume'
    );
    expect(nextLocalBackupLabel(at(1, 9).toISOString(), 'weekly', at(20, 9))).toBe(
      'Next backup when you open Yume'
    );
  });

  it('names the date for weekly and monthly, matching the window isLocalBackupDue uses', () => {
    const last = at(20, 9);
    // Six and a half days after 9 AM on 20 September.
    const due = at(26, 21);
    expect(nextLocalBackupLabel(last.toISOString(), 'weekly', at(22, 9))).toMatch(
      /^Backs up when you open Yume on or after 26 Sept?$/
    );
    expect(isLocalBackupDue(last.toISOString(), 'weekly', at(26, 20))).toBe(false);
    expect(isLocalBackupDue(last.toISOString(), 'weekly', due)).toBe(true);
  });
});

describe('writeLocalBackupNow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (StorageAccessFramework.deleteAsync as jest.Mock).mockResolvedValue(undefined);
    (StorageAccessFramework.readAsStringAsync as jest.Mock).mockResolvedValue(readableBackup);
  });

  it('keeps the last copy when the provider reports success but saves incomplete data', async () => {
    const old = 'content://folder/yume-backup-' + toLocalIsoDate(new Date()) + '.json';
    const saf = jest.mocked(StorageAccessFramework);
    saf.readDirectoryAsync.mockResolvedValue([old]);
    saf.createFileAsync.mockResolvedValue('content://partial');
    saf.writeAsStringAsync.mockImplementationOnce(async () => {
      saf.readAsStringAsync.mockResolvedValueOnce('{');
    });
    await expect(writeLocalBackupNow('content://folder')).rejects.toThrow('verification');
    expect(saf.deleteAsync).toHaveBeenCalledWith('content://partial');
    expect(saf.deleteAsync).not.toHaveBeenCalledWith(old);
    expect(require('@/db/settings').setLastLocalBackupAt).not.toHaveBeenCalled();
  });

  it('replaces an existing same-day backup, deleting the old one only after the new one is written', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const existingUri = `content://tree/primary/yume-backup-${todayIso}`;
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([
      existingUri,
      'content://tree/primary/yume-backup-2020-01-01', // an older day’s file — left alone
    ]);
    (StorageAccessFramework.createFileAsync as jest.Mock).mockResolvedValue('content://new-file');

    await writeLocalBackupNow('content://tree/primary');

    expect(StorageAccessFramework.deleteAsync).toHaveBeenCalledTimes(1);
    expect(StorageAccessFramework.deleteAsync).toHaveBeenCalledWith(existingUri);
    expect(StorageAccessFramework.createFileAsync).toHaveBeenCalledWith(
      'content://tree/primary',
      `yume-backup-${todayIso}`,
      'application/json'
    );
    const writeOrder = (StorageAccessFramework.writeAsStringAsync as jest.Mock).mock.invocationCallOrder[0];
    const deleteOrder = (StorageAccessFramework.deleteAsync as jest.Mock).mock.invocationCallOrder[0];
    expect(writeOrder).toBeLessThan(deleteOrder);
  });

  it('writes the backup even when another file in the folder has a name that cannot be decoded', async () => {
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([
      'content://tree/primary/100%-done',
    ]);
    (StorageAccessFramework.createFileAsync as jest.Mock).mockResolvedValue('content://new-file');

    await expect(writeLocalBackupNow('content://tree/primary')).resolves.toEqual(
      expect.objectContaining({ sizeBytes: expect.any(Number) })
    );
    expect(StorageAccessFramework.deleteAsync).not.toHaveBeenCalled();
  });

  it('keeps today’s existing backup when writing the new one fails, and removes the half-written file', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const existingUri = `content://tree/primary/yume-backup-${todayIso}`;
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([existingUri]);
    (StorageAccessFramework.createFileAsync as jest.Mock).mockResolvedValue('content://new-file');
    (StorageAccessFramework.writeAsStringAsync as jest.Mock).mockRejectedValueOnce(new Error('disk full'));

    await expect(writeLocalBackupNow('content://tree/primary')).rejects.toThrow('disk full');

    const deleted = (StorageAccessFramework.deleteAsync as jest.Mock).mock.calls.map((c) => c[0]);
    expect(deleted).toEqual(['content://new-file']);
    expect(deleted).not.toContain(existingUri);
  });

  it('creates the file with no delete when nothing exists for today yet', async () => {
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([]);
    (StorageAccessFramework.createFileAsync as jest.Mock).mockResolvedValue('content://new-file');

    await writeLocalBackupNow('content://tree/primary');

    expect(StorageAccessFramework.deleteAsync).not.toHaveBeenCalled();
    expect(StorageAccessFramework.createFileAsync).toHaveBeenCalled();
  });

  it('never deletes a different day’s backup file', async () => {
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([
      'content://tree/primary/yume-backup-2020-01-01',
      'content://tree/primary/yume-backup-2020-01-02',
    ]);
    (StorageAccessFramework.createFileAsync as jest.Mock).mockResolvedValue('content://new-file');

    await writeLocalBackupNow('content://tree/primary');

    expect(StorageAccessFramework.deleteAsync).not.toHaveBeenCalled();
  });

  it('prunes the oldest backups once more than 14 days have accumulated, keeping the newest 14', async () => {
    // 20 distinct past days plus whatever today writes — the 6 oldest should
    // be pruned, none of the recent 14 touched.
    const days = Array.from({ length: 20 }, (_, i) => {
      const d = String(i + 1).padStart(2, '0');
      return `content://tree/primary/yume-backup-2025-01-${d}`;
    });
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue(days);
    (StorageAccessFramework.createFileAsync as jest.Mock).mockResolvedValue('content://new-file');

    await writeLocalBackupNow('content://tree/primary');

    const deleted = (StorageAccessFramework.deleteAsync as jest.Mock).mock.calls.map((c) => c[0]);
    expect(deleted).toEqual(days.slice(0, 6));
    expect(deleted).not.toContain(days[6]);
  });
});

describe('listLocalBackups', () => {
  const folder = 'content://folder';
  const file = (date: string) => `${folder}/yume-backup-${date}`;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('reuses a display summary only with matching metadata and reads fresh for backup decisions', async () => {
    const uri = file('2026-10-07');
    const read = jest.mocked(StorageAccessFramework.readAsStringAsync);
    jest.mocked(StorageAccessFramework.readDirectoryAsync).mockResolvedValue([uri]);
    read.mockResolvedValue(readableBackup);
    mockFileInfo.mockReturnValue({ exists: true, size: readableBackup.length, modificationTime: 100 });
    const options = { reuseSummaries: true };
    await listLocalBackups(folder, undefined, options);
    await listLocalBackups(folder, undefined, options);
    expect(read).toHaveBeenCalledTimes(1);
    mockFileInfo.mockReturnValue({ exists: true, size: readableBackup.length, modificationTime: 150 });
    await listLocalBackups(folder);
    await listLocalBackups(folder, undefined, options);
    expect(read).toHaveBeenCalledTimes(2);
    await listLocalBackups(folder);
    expect(read).toHaveBeenCalledTimes(3);
    mockFileInfo.mockReturnValue({ exists: true, size: readableBackup.length, modificationTime: 200 });
    await listLocalBackups(folder, undefined, options);
    expect(read).toHaveBeenCalledTimes(4);
  });

  it('lists backup files newest first, each with what is inside', async () => {
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([
      file('2026-09-22'),
      `${folder}/notes.txt`,
      file('2026-09-25'),
    ]);
    (StorageAccessFramework.readAsStringAsync as jest.Mock).mockImplementation(async (uri: string) =>
      JSON.stringify({ exportedAt: `${uri.slice(-10)}T10:00:00Z`, tables: { transactions: [{}, {}] } })
    );
    const files = await listLocalBackups(folder);
    expect(files.map((f) => [f.uri, f.exportedAt, f.summary])).toEqual([
      [file('2026-09-25'), '2026-09-25T10:00:00Z', { entries: 2 }],
      [file('2026-09-22'), '2026-09-22T10:00:00Z', { entries: 2 }],
    ]);
    expect(files[0].sizeBytes).toBeGreaterThan(0);
  });

  it('keeps a file it can’t read in the list, with nothing to restore', async () => {
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([file('2026-09-25')]);
    (StorageAccessFramework.readAsStringAsync as jest.Mock).mockResolvedValue('not json');
    expect(await listLocalBackups(folder)).toEqual([
      { uri: file('2026-09-25'), exportedAt: null, sizeBytes: 0, summary: null },
    ]);
  });

  it('shows at most the newest few', async () => {
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue(
      Array.from({ length: 20 }, (_, i) => file(`2026-09-${String(i + 1).padStart(2, '0')}`))
    );
    (StorageAccessFramework.readAsStringAsync as jest.Mock).mockResolvedValue(
      '{"tables":{"transactions":[]}}'
    );
    const files = await listLocalBackups(folder, 14);
    expect(files).toHaveLength(14);
    expect(files[0].uri).toBe(file('2026-09-20'));
  });

  it('refreshes files even when the URI stays the same', async () => {
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([file('2026-09-25')]);
    (StorageAccessFramework.readAsStringAsync as jest.Mock).mockResolvedValue(
      JSON.stringify({ exportedAt: '2026-09-25T10:00:00Z', tables: { transactions: [{}] } })
    );
    await listLocalBackups(folder);
    expect(StorageAccessFramework.readAsStringAsync).toHaveBeenCalledTimes(1);
    (StorageAccessFramework.readAsStringAsync as jest.Mock).mockResolvedValue(
      JSON.stringify({ exportedAt: '2026-09-25T11:00:00Z', tables: { transactions: [{}, {}] } })
    );
    const second = await listLocalBackups(folder);
    expect(StorageAccessFramework.readAsStringAsync).toHaveBeenCalledTimes(2);
    expect(second[0].summary).toEqual({ entries: 2 });
    expect(second[0].exportedAt).toBe('2026-09-25T11:00:00Z');
  });

  it('forgets the summary of a file that has left the folder', async () => {
    const uri = file('2026-10-06');
    const read = jest.mocked(StorageAccessFramework.readAsStringAsync);
    const listFolder = jest.mocked(StorageAccessFramework.readDirectoryAsync);
    read.mockResolvedValue(readableBackup);
    mockFileInfo.mockReturnValue({ exists: true, size: readableBackup.length, modificationTime: 100 });
    const options = { reuseSummaries: true };
    listFolder.mockResolvedValue([uri]);
    await listLocalBackups(folder, undefined, options);
    listFolder.mockResolvedValue([]);
    await listLocalBackups(folder, undefined, options);
    listFolder.mockResolvedValue([uri]);
    await listLocalBackups(folder, undefined, options);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('reads a file again when it could not be read as a backup last time', async () => {
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([file('2026-09-25')]);
    (StorageAccessFramework.readAsStringAsync as jest.Mock).mockResolvedValue('not json');
    await listLocalBackups(folder);
    await listLocalBackups(folder);
    expect(StorageAccessFramework.readAsStringAsync).toHaveBeenCalledTimes(2);
  });
});

// What Android's storage provider really hands back for a file in a chosen
// folder: the folder and the file are both encoded into the URI.
const safUri = (folderPath: string, fileName: string) =>
  `content://com.android.externalstorage.documents/tree/primary%3A${encodeURIComponent(folderPath)}/document/primary%3A${encodeURIComponent(`${folderPath}/${fileName}`)}`;

describe('recognising backup files by their own name', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (StorageAccessFramework.deleteAsync as jest.Mock).mockResolvedValue(undefined);
    (StorageAccessFramework.readAsStringAsync as jest.Mock).mockResolvedValue(readableBackup);
  });

  it('reads the day from the file name, with or without the .json Android adds or a " (1)" copy', () => {
    expect(backupFileDate(safUri('Backups', 'yume-backup-2026-09-30'))).toBe('2026-09-30');
    expect(backupFileDate(safUri('Backups', 'yume-backup-2026-09-30.json'))).toBe('2026-09-30');
    expect(backupFileDate(safUri('Backups', 'yume-backup-2026-09-30 (1).json'))).toBe('2026-09-30');
    expect(backupFileDate('content://tree/primary/yume-backup-2026-09-30')).toBe('2026-09-30');
    expect(backupFileDate('content://tree/primary%3Ayume-backup-2026-09-30.json')).toBe('2026-09-30');
  });

  it('ignores files that only mention the name, and URIs it cannot decode', () => {
    expect(backupFileDate(safUri('Backups', 'my-yume-backup-2026-09-30.txt'))).toBeNull();
    expect(backupFileDate(safUri('Backups', 'yume-backup-2026-09-30-notes.txt'))).toBeNull();
    expect(backupFileDate(safUri('Backups', 'yume-backup-latest'))).toBeNull();
    expect(backupFileDate(safUri('Backups', 'holiday.jpg'))).toBeNull();
    expect(backupFileDate('content://tree/primary/100%/yume-backup-2026-09-30')).toBeNull();
  });

  it('does not treat a folder named like a backup as a pile of backups', async () => {
    const folder = 'yume-backup-archive';
    const unrelated = Array.from({ length: 20 }, (_, i) => safUri(folder, `photo-${i}.jpg`));
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue(unrelated);
    (StorageAccessFramework.createFileAsync as jest.Mock).mockResolvedValue('content://new-file');

    await writeLocalBackupNow(`content://folder/${folder}`);

    expect(StorageAccessFramework.deleteAsync).not.toHaveBeenCalled();
    expect(await listLocalBackups(`content://folder/${folder}`)).toEqual([]);
  });

  it('prunes by the day in the name, even when Android added .json or copies are numbered', async () => {
    const dated = (n: number, suffix = '.json') =>
      safUri('Backups', `yume-backup-2025-02-${String(n).padStart(2, '0')}${suffix}`);
    const uris = [
      ...Array.from({ length: 16 }, (_, i) => dated(i + 1)),
      dated(16, ' (1).json'), // a same-day copy sorts after its original
    ];
    const shuffled = [...uris].reverse();
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([
      ...shuffled,
      safUri('Backups', 'keep-me.txt'),
    ]);
    (StorageAccessFramework.createFileAsync as jest.Mock).mockResolvedValue('content://new-file');

    await writeLocalBackupNow('content://folder/Backups');

    const deleted = (StorageAccessFramework.deleteAsync as jest.Mock).mock.calls.map((c) => c[0]);
    expect(deleted).toEqual(uris.slice(0, 3));
    expect(deleted).not.toContain(safUri('Backups', 'keep-me.txt'));
  });

  it('prunes an original before its newer numbered copy of the same day', async () => {
    const day = (n: number, suffix = '.json') =>
      safUri('Backups', `yume-backup-2025-02-${String(n).padStart(2, '0')}${suffix}`);
    const original = day(1);
    const copies = [day(1, ' (10).json'), day(1, ' (2).json')];
    const later = Array.from({ length: 12 }, (_, i) => day(i + 2));
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([
      ...copies,
      original,
      ...later,
    ]);
    (StorageAccessFramework.createFileAsync as jest.Mock).mockResolvedValue('content://new-file');

    await writeLocalBackupNow('content://folder/Backups');

    expect((StorageAccessFramework.deleteAsync as jest.Mock).mock.calls.map((c) => c[0])).toEqual([original]);
  });

  it('skips same-day replacement and pruning on a manual write when one managed backup is unreadable', async () => {
    const day = (n: number) => safUri('Backups', `yume-backup-2025-03-${String(n).padStart(2, '0')}.json`);
    const uris = Array.from({ length: 15 }, (_, i) => day(i + 1));
    const today = safUri('Backups', `yume-backup-${toLocalIsoDate(new Date())}.json`);
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([today, ...uris]);
    (StorageAccessFramework.readAsStringAsync as jest.Mock).mockImplementation(async (uri) => {
      if (uri === today) throw new Error('storage hiccup');
      return readableBackup;
    });
    (StorageAccessFramework.createFileAsync as jest.Mock).mockResolvedValue('content://new-file');
    await writeLocalBackupNow('content://folder/Backups');
    expect(StorageAccessFramework.writeAsStringAsync).toHaveBeenCalled();
    expect(StorageAccessFramework.deleteAsync).not.toHaveBeenCalled();
  });

  it('replaces today’s file even when Android named it with .json or a copy number', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const today = safUri('Backups', `yume-backup-${todayIso}.json`);
    const todayCopy = safUri('Backups', `yume-backup-${todayIso} (1).json`);
    const yesterday = safUri('Backups', 'yume-backup-2020-01-01.json');
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([today, todayCopy, yesterday]);
    (StorageAccessFramework.createFileAsync as jest.Mock).mockResolvedValue('content://new-file');

    await writeLocalBackupNow('content://folder/Backups');

    const deleted = (StorageAccessFramework.deleteAsync as jest.Mock).mock.calls.map((c) => c[0]);
    expect(deleted.sort()).toEqual([today, todayCopy].sort());
  });

  it('reports the size in bytes, not characters', async () => {
    const { buildBackupSnapshot } = jest.requireMock('./backup');
    (buildBackupSnapshot as jest.Mock).mockResolvedValueOnce({ exportedAt: 'x', tables: { note: '₹₹₹₹' } });
    (StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([]);
    (StorageAccessFramework.createFileAsync as jest.Mock).mockResolvedValue('content://new-file');

    const { sizeBytes } = await writeLocalBackupNow('content://folder/Backups');

    const written = (StorageAccessFramework.writeAsStringAsync as jest.Mock).mock.calls[0][1] as string;
    expect(written.length).toBeLessThan(sizeBytes);
    expect(sizeBytes).toBe(Buffer.byteLength(written, 'utf8'));
  });
});

describe('folder discovery and automatic backup protection', () => {
  const saf = StorageAccessFramework as jest.Mocked<typeof StorageAccessFramework>;
  const settings = jest.requireMock('@/db/settings');
  beforeEach(() => jest.clearAllMocks());

  it('picking a folder grants access without adopting or writing it', async () => {
    (saf.requestDirectoryPermissionsAsync as jest.Mock).mockResolvedValue({
      granted: true,
      directoryUri: 'content://existing',
    });
    expect(await pickBackupFolder()).toBe('content://existing');
    expect(settings.setLocalBackupFolderUri).not.toHaveBeenCalled();
    expect(saf.createFileAsync).not.toHaveBeenCalled();
  });

  it('selects by actual export time before applying a limit, and discovers exported copies', async () => {
    const oldName = 'content://folder/yume-backup-2026-01-01.json';
    const newName = 'content://folder/yume-backup-2026-10-11.json';
    const exported = 'content://folder/yume-backup-1791690000000.json';
    saf.readDirectoryAsync.mockResolvedValue([oldName, newName, exported]);
    saf.readAsStringAsync.mockImplementation(async (uri) =>
      JSON.stringify({
        exportedAt: uri === oldName ? '2026-10-11T12:00:00Z' : '2026-10-10T12:00:00Z',
        tables: { transactions: [] },
      })
    );
    const list = await listLocalBackups('content://folder', 1);
    expect(list[0].uri).toBe(oldName);
    expect(saf.readAsStringAsync).toHaveBeenCalledTimes(3);
  });

  it('never marks a corrupt file as the latest valid backup', async () => {
    saf.readDirectoryAsync.mockResolvedValue([
      'content://folder/yume-backup-2026-10-11',
      'content://folder/yume-backup-2026-10-10',
    ]);
    saf.readAsStringAsync.mockImplementation(async (uri) =>
      uri.endsWith('11')
        ? 'invalid'
        : JSON.stringify({ exportedAt: '2026-10-10T12:00:00Z', tables: { transactions: [] } })
    );
    expect((await listLocalBackups('content://folder'))[0].summary).not.toBeNull();
  });

  it('pauses automatic writes when the folder contains unreviewed newer data', async () => {
    settings.getLocalBackupFolderUri.mockResolvedValue('content://folder');
    settings.getLastLocalBackupAt.mockResolvedValue('2026-10-01T00:00:00Z');
    settings.getBackupFrequency.mockResolvedValue('daily');
    saf.readDirectoryAsync.mockResolvedValue(['content://folder/yume-backup-2026-10-11']);
    saf.readAsStringAsync.mockResolvedValue(
      JSON.stringify({ exportedAt: '2026-10-11T12:00:00Z', tables: { transactions: [] } })
    );
    await runLocalBackupIfDue();
    expect(saf.createFileAsync).not.toHaveBeenCalled();
    expect(settings.setLastLocalBackupResult).toHaveBeenCalledWith(
      expect.objectContaining({ ok: false, error: expect.stringContaining('need review') })
    );
  });

  it('keeps backing up each day when an earlier backup was made with the phone’s clock ahead', async () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const ahead = new Date(Date.now() + dayMs * 90);
    const yesterday = new Date(Date.now() - dayMs);
    const files: Record<string, Date> = {
      [`content://folder/yume-backup-${toLocalIsoDate(ahead)}`]: ahead,
      [`content://folder/yume-backup-${toLocalIsoDate(yesterday)}`]: yesterday,
    };
    settings.getLocalBackupFolderUri.mockResolvedValue('content://folder');
    settings.getLastLocalBackupAt.mockResolvedValue(yesterday.toISOString());
    settings.getBackupFrequency.mockResolvedValue('daily');
    saf.readDirectoryAsync.mockResolvedValue(Object.keys(files));
    saf.readAsStringAsync.mockImplementation(async (uri) =>
      JSON.stringify({ exportedAt: files[uri].toISOString(), tables: { transactions: [] } })
    );
    saf.createFileAsync.mockResolvedValue('content://new');

    await runLocalBackupIfDue();
    expect(saf.createFileAsync).toHaveBeenCalledTimes(1);
    expect(saf.deleteAsync).not.toHaveBeenCalled();
    expect(settings.setLastLocalBackupResult).toHaveBeenCalledWith(expect.objectContaining({ ok: true }));

    // A phone that has never backed up here still asks for a review first: the file may be another phone's.
    saf.createFileAsync.mockClear();
    settings.getLastLocalBackupAt.mockResolvedValue(null);
    await runLocalBackupIfDue();
    expect(saf.createFileAsync).not.toHaveBeenCalled();
  });

  it('waits for a manual backup before checking whether an automatic backup is due', async () => {
    settings.getLocalBackupFolderUri.mockResolvedValue('content://folder');
    settings.getBackupFrequency.mockResolvedValue('daily');
    settings.getLastLocalBackupAt.mockResolvedValue(null);
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => (release = resolve));
    const manual = queueLocalBackup(async () => {
      await waiting;
      settings.getLastLocalBackupAt.mockResolvedValue(new Date().toISOString());
    });
    const automatic = runLocalBackupIfDue();
    await Promise.resolve();
    expect(settings.getLastLocalBackupAt).not.toHaveBeenCalled();

    release();
    await Promise.all([manual, automatic]);
    expect(settings.getLastLocalBackupAt).toHaveBeenCalledTimes(1);
    expect(saf.createFileAsync).not.toHaveBeenCalled();
  });

  it('keeps the backup queue usable after a failure', async () => {
    const failed = queueLocalBackup(async () => {
      throw new Error('write failed');
    });
    const next = queueLocalBackup(async () => 'saved');
    await expect(failed).rejects.toThrow('write failed');
    await expect(next).resolves.toBe('saved');
  });

  it('does not read the folder at all when this phone’s own record says nothing is due', async () => {
    settings.getLocalBackupFolderUri.mockResolvedValue('content://folder');
    settings.getLastLocalBackupAt.mockResolvedValue(new Date().toISOString());
    settings.getBackupFrequency.mockResolvedValue('daily');
    await runLocalBackupIfDue();
    expect(saf.readDirectoryAsync).not.toHaveBeenCalled();
    expect(saf.readAsStringAsync).not.toHaveBeenCalled();
  });

  it('backs up into a folder whose backup files are all unreadable, keeping them', async () => {
    settings.getLocalBackupFolderUri.mockResolvedValue('content://folder');
    settings.getLastLocalBackupAt.mockResolvedValue('2026-10-01T00:00:00Z');
    settings.getBackupFrequency.mockResolvedValue('daily');
    saf.readDirectoryAsync.mockResolvedValue([`content://folder/yume-backup-${toLocalIsoDate(new Date())}`]);
    saf.readAsStringAsync.mockResolvedValue('{ half a file');
    saf.createFileAsync.mockResolvedValue('content://new');
    await runLocalBackupIfDue();
    expect(saf.createFileAsync).toHaveBeenCalledTimes(1);
    expect(saf.deleteAsync).not.toHaveBeenCalled();
    expect(settings.setLastLocalBackupResult).toHaveBeenCalledWith(expect.objectContaining({ ok: true }));
  });

  it('preserves existing files when explicitly starting backups in an occupied folder', async () => {
    saf.readDirectoryAsync.mockResolvedValue([`content://folder/yume-backup-${toLocalIsoDate(new Date())}`]);
    saf.createFileAsync.mockResolvedValue('content://new');
    await writeLocalBackupNow('content://folder', { preserveExisting: true });
    expect(saf.deleteAsync).not.toHaveBeenCalled();
  });

  it('keeps unreadable backups even when readable files fill the display list', async () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const lastBackupAt = new Date(now - dayMs * 2).toISOString();
    const unreadable = `content://folder/yume-backup-${toLocalIsoDate(new Date(now))}`;
    const readable = Array.from({ length: 14 }, (_, index) => {
      return `content://folder/yume-backup-${toLocalIsoDate(new Date(now - dayMs * (index + 2)))}`;
    });
    settings.getLocalBackupFolderUri.mockResolvedValue('content://folder');
    settings.getLastLocalBackupAt.mockResolvedValue(lastBackupAt);
    settings.getBackupFrequency.mockResolvedValue('daily');
    saf.readDirectoryAsync.mockResolvedValue([unreadable, ...readable]);
    saf.readAsStringAsync.mockImplementation(async (uri) => {
      if (uri === unreadable) throw new Error('Provider temporarily unavailable');
      return JSON.stringify({ exportedAt: lastBackupAt, tables: { transactions: [] } });
    });
    saf.createFileAsync.mockResolvedValue('content://new');

    await runLocalBackupIfDue();

    expect(saf.createFileAsync).toHaveBeenCalledTimes(1);
    expect(saf.deleteAsync).not.toHaveBeenCalled();
    expect(settings.setLastLocalBackupResult).toHaveBeenCalledWith(expect.objectContaining({ ok: true }));
  });
});

describe('readLocalBackup', () => {
  const read = StorageAccessFramework.readAsStringAsync as jest.Mock;

  it('rejects a provider-reported oversized file without reading the content', async () => {
    read.mockClear();
    mockFileInfo.mockReturnValue({ exists: true, size: 150 * 1024 * 1024 + 1 });
    await expect(readLocalBackup('content://folder/huge.json')).rejects.toThrow(/too large/);
    expect(read).not.toHaveBeenCalled();
  });

  it('reads a backup file as it is', async () => {
    read.mockResolvedValueOnce(
      JSON.stringify({ formatVersion: 6, tables: { transactions: [], accounts: [] } })
    );
    await expect(readLocalBackup('content://folder/yume-2026-11-14.json')).resolves.toMatchObject({
      formatVersion: 6,
    });
  });

  it('says plainly that a damaged file is not a backup, instead of the parser’s own message', async () => {
    read.mockResolvedValueOnce('{"formatVersion": 6, "tables": {');
    await expect(readLocalBackup('content://folder/yume-2026-11-14.json')).rejects.toThrow(
      'This backup file is damaged or isn’t a Yume backup. Nothing was changed.'
    );
  });

  it('says the same for a file that is not JSON at all', async () => {
    read.mockResolvedValueOnce('hello');
    await expect(readLocalBackup('content://folder/notes.json')).rejects.toThrow(
      /damaged or isn’t a Yume backup/
    );
  });

  it('refuses a file too large to be a backup before reading it as JSON', async () => {
    read.mockResolvedValueOnce('x'.repeat(150 * 1024 * 1024 + 1));
    await expect(readLocalBackup('content://folder/huge.json')).rejects.toThrow(/too large/);
  });
});

it('refuses oversized output before touching the folder', async () => {
  const saf = jest.requireMock('expo-file-system/legacy').StorageAccessFramework;
  saf.readDirectoryAsync.mockClear();
  jest.requireMock('./backup').isTooLargeForBackup.mockReturnValueOnce(true);
  await expect(writeLocalBackupNow('content://folder')).rejects.toThrow(/size limit/);
  expect(saf.readDirectoryAsync).not.toHaveBeenCalled();
});
