/**
 * Backup has visible save/restore actions, an optional schedule and a compact backup history.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.setTimeout(30000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
// The sky header reads the theme's colours; this file's settings mock has no cached theme.
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: '#8FCBFF', secondary: '#8FE8C8', onAccent: '#12130F' }),
}));
jest.mock('@/features/backup/RestorePreviewSheet', () => ({ RestorePreviewSheet: () => null }));
jest.mock('@/lib/restoreSync', () => ({ resyncAfterRestore: jest.fn(async () => {}) }));
// A stand-in File that remembers what was written and whether it was deleted, so a test can see that the
// temporary export never outlives the share.
const mockCreated: { name: string; deleted: boolean; content?: unknown }[] = [];
jest.mock('expo-file-system', () => ({
  Paths: { document: 'documents' },
  File: class {
    record: { name: string; deleted: boolean; content?: unknown };
    uri: string;
    constructor(_dir: unknown, name?: string) {
      this.uri = `file://documents/${name}`;
      this.record = { name: name ?? '', deleted: false };
    }
    get exists() {
      return !this.record.deleted;
    }
    create() {
      mockCreated.push(this.record);
    }
    write(content: unknown) {
      this.record.content = content;
    }
    delete() {
      this.record.deleted = true;
    }
  },
}));
const mockSharing = { isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => {}) };
// Read lazily: the imports below run before `mockSharing` is initialised.
jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => mockSharing.isAvailableAsync(),
  shareAsync: (...args: unknown[]) => (mockSharing.shareAsync as (...a: unknown[]) => unknown)(...args),
}));
jest.mock('@/components/AppDialog', () => ({ showAlert: jest.fn() }));
jest.mock('expo-document-picker', () => ({}));
jest.mock('@/lib/backup', () => ({
  buildBackupSnapshot: jest.fn(),
  summarizeSnapshot: jest.fn(() => ({ entries: 1 })),
  getCurrentSummary: jest.fn(async () => ({ entries: 0 })),
  countMissingEntries: jest.fn(),
  isTooLargeForBackup: jest.fn(() => false),
}));
const mockState = {
  folder: null as string | null,
  files: [] as unknown[],
  lastAt: null as string | null,
  offPhoneAt: null as string | null,
  result: null as null | { at: string; ok: boolean; sizeBytes?: number; error?: string },
};
jest.mock('@/lib/localBackup', () => ({
  localBackupNeedsReview: jest.requireActual('@/lib/localBackup').localBackupNeedsReview,
  latestBackup: jest.requireActual('@/lib/localBackup').latestBackup,
  pickBackupFolder: jest.fn(),
  forgetBackupFolder: jest.fn(),
  writeLocalBackupNow: jest.fn(),
  queueLocalBackup: (backup: () => Promise<unknown>) => backup(),
  listLocalBackups: jest.fn(async () => mockState.files),
  readLocalBackup: jest.fn(async () => ({})),
  nextLocalBackupLabel: () => 'Next backup tomorrow',
}));
jest.mock('@/db/settings', () => ({
  getLocalBackupFolderUri: async () => mockState.folder,
  getLastLocalBackupAt: async () => mockState.lastAt,
  getBackupFrequency: async () => 'daily',
  setBackupFrequency: jest.fn(),
  adoptBackupFolder: jest.fn(),
  setLastLocalBackupAt: jest.fn(),
  getLastLocalBackupResult: async () => mockState.result,
  setLastLocalBackupResult: jest.fn(),
  getLastOffPhoneCopyAt: async () => mockState.offPhoneAt,
  setLastOffPhoneCopyAt: jest.fn(async (iso: string) => {
    mockState.offPhoneAt = iso;
  }),
  getNotificationPrefs: async () => ({}),
}));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));
let mockLocked = false;
jest.mock('@/lib/AppLockContext', () => ({ useAppLock: () => ({ lockEnabled: mockLocked }) }));
jest.mock('@/lib/appLock', () => ({
  authenticate: jest.fn(async () => false),
  withoutRelock: (fn: () => unknown) => fn(),
}));
jest.mock('@/lib/backupImport', () => ({
  ...jest.requireActual('@/lib/backupImport'),
  pickSnapshot: jest.fn(),
}));
jest.mock('@/widgets/notifyWidgets', () => ({ refreshAllWidgets: jest.fn() }));
jest.mock('@/lib/safetyCopy', () => ({
  getSafetyCopyInfo: jest.fn(async () => null),
  undoLastRestore: jest.fn(),
  restoreKeepingSafetyCopy: jest.fn(),
  SafetyCopyError: class extends Error {},
}));

import { BackupRow } from '@/features/backup/BackupRow';
import { BackupStatusCard } from '@/features/backup/BackupStatusCard';
import BackupScreen from '../../../app/backup';
import { getSafetyCopyInfo } from '@/lib/safetyCopy';
import { RestorePreviewSheet } from './RestorePreviewSheet';

it('labels an older recovery copy without promising it undoes the latest restore', async () => {
  (getSafetyCopyInfo as jest.Mock).mockResolvedValueOnce({
    savedAt: '2026-09-01T00:00:00Z',
    transactions: 2,
    accounts: 1,
  });
  const tree = await render();
  const labels = tree.root.findAllByType(Text).map((n) => [n.props.children].flat(Infinity).join(''));
  expect(labels).toContain('Saved recovery snapshot');
  expect(labels.join(' ')).not.toContain('Before your last restore');
  expect(
    tree.root.findAll((n) => n.props.accessibilityLabel === 'Put back the saved recovery snapshot').length
  ).toBeGreaterThan(0);
  act(() => tree.unmount());
});
import { readLocalBackup } from '@/lib/localBackup';

const file = (n: number) => ({
  uri: `content://backups/${n}`,
  exportedAt: new Date(2026, 9, n, 14, 5).toISOString(),
  sizeBytes: 280000,
  summary: { entries: 200 + n },
});

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<BackupScreen />);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return tree;
}
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const buttons = (tree: ReactTestRenderer, title: string) =>
  tree.root.findAll((n) => n.props.title === title && typeof n.props.onPress === 'function');

// Loads React Native's lazily-required components once, with a generous budget.
beforeAll(async () => {
  await render();
}, 180000);

beforeEach(() => {
  jest.clearAllMocks();
  mockCreated.length = 0;
  mockSharing.isAvailableAsync.mockResolvedValue(true);
  mockSharing.shareAsync.mockResolvedValue(undefined);
  mockState.folder = null;
  mockState.files = [];
  mockState.lastAt = null;
  mockState.result = null;
  mockState.offPhoneAt = null;
});

describe('Backup & restore · status', () => {
  it('shows an unavailable recovery copy without hiding folder backup actions or offering Undo', async () => {
    mockState.folder = 'content://folder';
    (getSafetyCopyInfo as jest.Mock).mockRejectedValueOnce(new Error('Recovery copy is unreadable'));
    const tree = await render();

    expect(texts(tree)).toContain('Recovery snapshot unavailable');
    expect(buttons(tree, 'Back up now')).toHaveLength(1);
    expect(buttons(tree, 'Put back')).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('offers folder setup and a backup file without requiring a tab change', async () => {
    const tree = await render();
    const shown = texts(tree);
    expect(shown).toContain('No backup folder yet');
    expect(buttons(tree, 'Choose folder')).toHaveLength(1);
    expect(buttons(tree, 'Back up now')).toHaveLength(0);
    expect(shown).toContain('Save backup file');
    expect(shown).toContain('Restore from file');
    expect(shown).not.toContain('Save a copy');
    expect(shown).not.toContain('Forget folder');
  });

  it('says backed up today with the time, size and when the next one runs', async () => {
    mockState.folder = 'content://folder';
    mockState.lastAt = new Date().toISOString();
    mockState.result = { at: mockState.lastAt, ok: true, sizeBytes: 285491 };
    mockState.files = [{ ...file(1), exportedAt: mockState.lastAt, sizeBytes: 285491 }];
    const tree = await render();
    const shown = texts(tree);
    expect(shown).toContain('Backed up today');
    expect(shown.some((t) => t.includes('278.8 KB'))).toBe(true);
    expect(shown).toContain('Next backup tomorrow');
    expect(buttons(tree, 'Back up now')).toHaveLength(1);
    // The schedule sits on the card itself: three chips, with the current one selected.
    const chips = tree.root.findAll(
      (n) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function'
    );
    expect(chips).toHaveLength(3);
    expect(chips.filter((c) => c.props.accessibilityState.selected)).toHaveLength(1);
    expect(texts(tree)).toContain('Forget folder');
  });

  it('shows why the last backup failed', async () => {
    mockState.folder = 'content://folder';
    mockState.lastAt = new Date().toISOString();
    mockState.result = { at: mockState.lastAt, ok: false, error: 'Folder is gone' };
    const shown = texts(await render());
    expect(shown).toContain('Last backup failed');
    expect(shown).toContain('Folder is gone');
  });
});

describe('Backup & restore · restore points', () => {
  beforeEach(() => {
    mockState.folder = 'content://folder';
    mockState.lastAt = new Date().toISOString();
    mockState.files = [5, 4, 3, 2, 1].map(file);
  });

  it('marks the newest backup it can read, the one the card above counts', async () => {
    mockState.files = [{ ...file(5), summary: null as never }, file(4)];
    const tree = await render();
    const rows = tree.root.findAllByType(BackupRow);
    expect(rows.map((r) => !!r.props.latest)).toEqual([false, true]);
    // A date is never cut short to one line.
    const title = rows[1].findAllByType(Text)[0];
    expect(title.props.numberOfLines).toBeUndefined();
  });

  it('passes over a backup made while the clock was ahead, in the card and in the list', async () => {
    const wrongClock = {
      ...file(5),
      uri: 'content://folder/yume-backup-2099-01-01',
      exportedAt: '2099-01-01T09:00:00.000Z',
      summary: { ...file(5).summary, entries: 999 },
    };
    const real = {
      ...file(4),
      uri: 'content://folder/yume-backup-2026-01-02',
      exportedAt: mockState.lastAt!,
      summary: { ...file(4).summary, entries: 12 },
    };
    mockState.files = [wrongClock, real];
    const tree = await render();
    const card = tree.root.findByType(BackupStatusCard);
    expect(card.props.latest).toMatchObject({ entries: 12 });
    expect(tree.root.findAllByType(BackupRow).map((r) => !!r.props.latest)).toEqual([false, true]);
  });

  it('lists the three newest, marks the latest, and expands in place', async () => {
    const tree = await render();
    expect(buttons(tree, 'Restore')).toHaveLength(3);
    expect(texts(tree)).toContain('Latest');
    expect(texts(tree)).toContain('See all 5');

    const seeAll = tree.root.find(
      (n) => n.props.accessibilityLabel === 'See all 5 backups' && typeof n.props.onPress === 'function'
    );
    act(() => seeAll.props.onPress());
    expect(buttons(tree, 'Restore')).toHaveLength(5);
    expect(texts(tree)).toContain('Show less');
    expect(texts(tree).filter((t) => t === 'Latest')).toHaveLength(1);

    const showLess = tree.root.find(
      (n) => n.props.accessibilityLabel === 'Show less, backups' && typeof n.props.onPress === 'function'
    );
    act(() => showLess.props.onPress());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
    });
    expect(buttons(tree, 'Restore')).toHaveLength(3);
  });

  it('restoring a backup reads that file for the preview', async () => {
    const tree = await render();
    await act(async () => {
      buttons(tree, 'Restore')[0].props.onPress();
    });
    expect(readLocalBackup).toHaveBeenCalledWith('content://backups/5');
  });

  it('says "1 entry", not "1 entries", for a backup with a single entry', async () => {
    mockState.files = [{ ...file(5), summary: { entries: 1 } }];
    const tree = await render();
    expect(texts(tree).some((t) => t.startsWith('1 entry ·'))).toBe(true);
    expect(texts(tree).some((t) => t.includes('1 entries'))).toBe(false);
  });

  it('keeps a file it cannot read in the list, with nothing to restore', async () => {
    mockState.files = [{ ...file(5), summary: null }];
    const tree = await render();
    expect(texts(tree)).toContain('Couldn’t read this file');
    expect(buttons(tree, 'Restore')[0].props.disabled).toBe(true);
  });
});

describe('Backup & restore · the temporary export file', () => {
  const exportJson = async (tree: ReactTestRenderer) => {
    const row = tree.root.find(
      (n) => n.props.label === 'Save backup file' && typeof n.props.onPress === 'function'
    );
    await act(async () => {
      await row.props.onPress();
    });
  };

  beforeEach(() => {
    const { buildBackupSnapshot } = jest.requireMock('@/lib/backup');
    buildBackupSnapshot.mockResolvedValue({ version: 1 });
  });

  it('is deleted once the share sheet has closed', async () => {
    await exportJson(await render());
    expect(mockSharing.shareAsync).toHaveBeenCalledTimes(1);
    expect(mockCreated).toHaveLength(1);
    expect(mockCreated[0].deleted).toBe(true);
  });

  it('is deleted even when sharing fails', async () => {
    mockSharing.shareAsync.mockRejectedValue(new Error('no share target'));
    await exportJson(await render());
    expect(mockCreated).toHaveLength(1);
    expect(mockCreated[0].deleted).toBe(true);
  });

  it('counts as a copy off the phone only once the person says so', async () => {
    const { buildBackupSnapshot } = jest.requireMock('@/lib/backup');
    const { setLastOffPhoneCopyAt } = jest.requireMock('@/db/settings');
    const { showAlert } = jest.requireMock('@/components/AppDialog');
    buildBackupSnapshot.mockResolvedValue({ exportedAt: '2026-10-05T08:00:00Z' });
    mockState.folder = 'content://folder';
    mockState.lastAt = new Date().toISOString();
    mockState.files = [{ ...file(1), exportedAt: mockState.lastAt }];
    const tree = await render();
    expect(texts(tree).join(' ')).toContain('Only on this phone.');
    await exportJson(tree);
    expect(setLastOffPhoneCopyAt).not.toHaveBeenCalled();
    const answers = showAlert.mock.calls.find(
      (call: unknown[]) => call[0] === 'Is the copy off this phone?'
    )[2] as { text: string; onPress?: () => void }[];
    await act(async () => answers.find((b) => b.text === 'Yes')!.onPress!());
    expect(setLastOffPhoneCopyAt).toHaveBeenCalledWith('2026-10-05T08:00:00Z');
    expect(texts(tree).join(' ')).toContain('Copy outside this phone:');
    expect(texts(tree).join(' ')).not.toContain('Only on this phone.');
  });

  it('stays “only on this phone” on No, and says so when the answer cannot be saved', async () => {
    const { buildBackupSnapshot } = jest.requireMock('@/lib/backup');
    const { setLastOffPhoneCopyAt } = jest.requireMock('@/db/settings');
    const { showAlert } = jest.requireMock('@/components/AppDialog');
    buildBackupSnapshot.mockResolvedValue({ exportedAt: '2026-10-05T08:00:00Z' });
    mockState.folder = 'content://folder';
    mockState.lastAt = new Date().toISOString();
    mockState.files = [{ ...file(1), exportedAt: mockState.lastAt }];
    const tree = await render();
    await exportJson(tree);
    const answers = showAlert.mock.calls.find(
      (call: unknown[]) => call[0] === 'Is the copy off this phone?'
    )[2] as { text: string; style?: string; onPress?: () => void }[];
    // Closing the question with the back button is a No as well.
    expect(answers.find((b) => b.text === 'No')).toMatchObject({ style: 'cancel' });
    setLastOffPhoneCopyAt.mockRejectedValueOnce(new Error('disk is full'));
    await act(async () => answers.find((b) => b.text === 'Yes')!.onPress!());
    expect(showAlert).toHaveBeenLastCalledWith('Couldn’t note the copy', 'disk is full');
    expect(texts(tree).join(' ')).toContain('Only on this phone.');
  });

  it('does not ask where the copy went when sharing failed', async () => {
    const { showAlert } = jest.requireMock('@/components/AppDialog');
    mockSharing.shareAsync.mockRejectedValue(new Error('no share target'));
    await exportJson(await render());
    expect(showAlert.mock.calls.some((call: unknown[]) => call[0] === 'Is the copy off this phone?')).toBe(
      false
    );
  });

  it('is deleted when sharing is not available at all', async () => {
    mockSharing.isAvailableAsync.mockResolvedValue(false);
    await exportJson(await render());
    expect(mockSharing.shareAsync).not.toHaveBeenCalled();
    expect(mockCreated[0].deleted).toBe(true);
  });
});

it('scans an occupied folder and reviews its latest backup before any write or adoption', async () => {
  const { pickBackupFolder, writeLocalBackupNow, listLocalBackups } = jest.requireMock('@/lib/localBackup');
  const { adoptBackupFolder } = jest.requireMock('@/db/settings');
  const { showAlert } = jest.requireMock('@/components/AppDialog');
  pickBackupFolder.mockResolvedValue('content://existing');
  mockState.files = [file(5), file(4)];
  const tree = await render();
  await act(async () => {
    await buttons(tree, 'Choose folder')[0].props.onPress();
  });
  expect(listLocalBackups).toHaveBeenCalledWith('content://existing');
  expect(writeLocalBackupNow).not.toHaveBeenCalled();
  expect(adoptBackupFolder).not.toHaveBeenCalled();
  const actions = showAlert.mock.calls.find(
    (call: unknown[]) => call[0] === 'Backups found in this folder'
  )[2];
  await act(async () => {
    await actions.find((action: { text: string }) => action.text === 'Review latest backup').onPress();
  });
  expect(readLocalBackup).toHaveBeenCalledWith('content://backups/5');
  expect(writeLocalBackupNow).not.toHaveBeenCalled();
  expect(adoptBackupFolder).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it('acts on "Keep current data" even while the page is still reading a slow folder again', async () => {
  const { showAlert } = jest.requireMock('@/components/AppDialog') as { showAlert: jest.Mock };
  const local = jest.requireMock('@/lib/localBackup');
  mockState.folder = 'content://slow';
  mockState.files = [file(1)];
  local.pickBackupFolder.mockResolvedValue('content://occupied');
  // The folder in use can’t be read, so the page offers another.
  local.listLocalBackups.mockRejectedValueOnce(new Error('No access'));
  const tree = await render();
  let release!: () => void;
  // The chosen folder answers; the page's own list, read again afterwards, does not until released.
  local.listLocalBackups
    .mockImplementationOnce(async () => [file(2)])
    .mockImplementationOnce(() => new Promise((resolve) => (release = () => resolve([file(1)]))));
  showAlert.mockClear();
  await act(async () => {
    void tree.root.findAll((n) => typeof n.props.onAction === 'function')[0].props.onAction();
    await new Promise((r) => setTimeout(r, 10));
  });
  const answers = showAlert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[];
  await act(async () => {
    answers.find((b) => b.text === 'Keep current data')!.onPress!();
    await new Promise((r) => setTimeout(r, 10));
  });
  expect(local.writeLocalBackupNow).toHaveBeenCalledWith(
    'content://occupied',
    expect.objectContaining({ preserveExisting: true, adopt: true })
  );
  await act(async () => release());
  mockState.folder = null;
  mockState.files = [];
  act(() => tree.unmount());
});

it('names the entries in the latest backup of an occupied folder in the singular or plural', async () => {
  const { pickBackupFolder } = jest.requireMock('@/lib/localBackup');
  const { showAlert } = jest.requireMock('@/components/AppDialog');
  pickBackupFolder.mockResolvedValue('content://existing');
  const message = async (entries: number) => {
    showAlert.mockClear();
    mockState.files = [{ ...file(5), summary: { entries } }];
    const tree = await render();
    await act(async () => {
      await buttons(tree, 'Choose folder')[0].props.onPress();
    });
    act(() => tree.unmount());
    return showAlert.mock.calls.find((call: unknown[]) => call[0] === 'Backups found in this folder')[1];
  };
  expect(await message(1)).toContain('· 1 entry. Review it');
  expect(await message(2)).toContain('· 2 entries. Review it');
});

it('does not claim a backup exists when only the saved settings say one exists', async () => {
  mockState.folder = 'content://empty';
  mockState.lastAt = new Date().toISOString();
  mockState.result = { at: mockState.lastAt, ok: true };
  mockState.files = [];
  const tree = await render();
  expect(texts(tree)).toContain('Not backed up yet');
  expect(texts(tree)).not.toContain('Backed up today');
  act(() => tree.unmount());
});

it('creates one backup in an empty folder even when Choose folder is tapped twice', async () => {
  const { pickBackupFolder, writeLocalBackupNow } = jest.requireMock('@/lib/localBackup');
  pickBackupFolder.mockResolvedValue('content://new-folder');
  writeLocalBackupNow.mockResolvedValue({ sizeBytes: 321 });
  mockState.files = [];
  const tree = await render();
  const choose = buttons(tree, 'Choose folder')[0].props.onPress;
  await act(async () => {
    await Promise.all([choose(), choose()]);
  });
  expect(pickBackupFolder).toHaveBeenCalledTimes(1);
  expect(writeLocalBackupNow).toHaveBeenCalledTimes(1);
  expect(writeLocalBackupNow).toHaveBeenCalledWith('content://new-folder', {
    preserveExisting: true,
    adopt: true,
  });
  act(() => tree.unmount());
});

it('reports a committed restore and resyncs even if adopting its backup folder fails', async () => {
  const { pickBackupFolder, readLocalBackup } = jest.requireMock('@/lib/localBackup');
  const { adoptBackupFolder } = jest.requireMock('@/db/settings');
  const { restoreKeepingSafetyCopy } = jest.requireMock('@/lib/safetyCopy');
  const { showAlert } = jest.requireMock('@/components/AppDialog');
  const { resyncAfterRestore } = jest.requireMock('@/lib/restoreSync');
  pickBackupFolder.mockResolvedValue('content://existing');
  mockState.files = [file(5)];
  readLocalBackup.mockResolvedValue({ exportedAt: '2026-10-01T00:00:00Z' });
  restoreKeepingSafetyCopy.mockResolvedValue({ skippedColumns: [], undoAvailable: true });
  adoptBackupFolder.mockRejectedValueOnce(new Error('folder save failed'));
  const tree = await render();
  await act(async () => buttons(tree, 'Choose folder')[0].props.onPress());
  const actions = showAlert.mock.calls.find(
    (call: unknown[]) => call[0] === 'Backups found in this folder'
  )[2];
  await act(async () =>
    actions.find((action: { text: string }) => action.text === 'Review latest backup').onPress()
  );
  await act(async () => tree.root.findByType(RestorePreviewSheet).props.onRestore());
  expect(restoreKeepingSafetyCopy).toHaveBeenCalledTimes(1);
  expect(resyncAfterRestore).toHaveBeenCalled();
  expect(showAlert).toHaveBeenCalledWith(
    'Restore complete',
    expect.stringContaining('backup folder settings couldn’t be saved'),
    expect.any(Array)
  );
  expect(showAlert.mock.calls.some((call: unknown[]) => call[0] === 'Something went wrong')).toBe(false);
  act(() => tree.unmount());
});

it('keeps recovery controls when the saved folder grant is revoked', async () => {
  mockState.folder = 'content://revoked-folder';
  const { listLocalBackups } = jest.requireMock('@/lib/localBackup');
  listLocalBackups.mockRejectedValueOnce(new Error('Folder permission revoked'));
  const tree = await render();
  const shown = texts(tree);
  expect(shown).toContain('Folder permission revoked');
  expect(shown).toContain('Save backup file');
  expect(shown).toContain('Restore from file');
  expect(shown).not.toContain('No backups yet');
  expect(buttons(tree, 'Choose another folder')).toHaveLength(1);
  act(() => tree.unmount());
});

it('preserves a newer backup found after the displayed list loaded', async () => {
  mockState.folder = 'content://folder';
  mockState.lastAt = '2026-12-01T10:00:00Z';
  mockState.files = [{ ...file(1), exportedAt: mockState.lastAt }];
  const tree = await render();
  const newer = { ...file(2), exportedAt: '2026-12-02T10:00:00Z' };
  const { listLocalBackups, writeLocalBackupNow } = jest.requireMock('@/lib/localBackup');
  listLocalBackups.mockResolvedValueOnce([newer]);
  writeLocalBackupNow.mockResolvedValueOnce({ sizeBytes: 200 });

  await act(async () => buttons(tree, 'Back up now')[0].props.onPress());

  expect(listLocalBackups).toHaveBeenCalledWith(mockState.folder, Infinity);
  expect(writeLocalBackupNow).toHaveBeenCalledWith(mockState.folder, {
    preserveExisting: true,
    scannedFiles: [newer],
  });
  act(() => tree.unmount());
});

it('does not write to a new folder when unlock is cancelled', async () => {
  const { pickBackupFolder, writeLocalBackupNow } = jest.requireMock('@/lib/localBackup');
  pickBackupFolder.mockResolvedValue('content://new');
  mockState.files = [];
  mockLocked = true;
  try {
    const tree = await render();
    await act(async () => {
      await buttons(tree, 'Choose folder')[0].props.onPress();
    });
    expect(jest.requireMock('@/lib/appLock').authenticate).toHaveBeenCalled();
    expect(writeLocalBackupNow).not.toHaveBeenCalled();
  } finally {
    mockLocked = false;
  }
});

it('reads the page again after a restore, and shows itself busy while restoring without a copy', async () => {
  const { restoreKeepingSafetyCopy, getSafetyCopyInfo, SafetyCopyError } =
    jest.requireMock('@/lib/safetyCopy');
  const { showAlert } = jest.requireMock('@/components/AppDialog');
  mockState.files = [file(5)];
  mockState.folder = 'content://tree/backups';
  const tree = await render();
  const reads = () => getSafetyCopyInfo.mock.calls.length;
  await act(async () => buttons(tree, 'Restore')[0].props.onPress());
  showAlert.mockClear();
  restoreKeepingSafetyCopy.mockRejectedValueOnce(new SafetyCopyError('Phone is full'));
  await act(async () => tree.root.findByType(RestorePreviewSheet).props.onRestore());
  const anyway = showAlert.mock.calls[0][2].find((b: { text: string }) => b.text === 'Restore anyway');
  let finish!: (v: unknown) => void;
  restoreKeepingSafetyCopy.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  await act(async () => void anyway.onPress());
  expect(buttons(tree, 'Back up now')[0].props.disabled).toBe(true);
  const before = reads();
  await act(async () => finish({ skippedColumns: [], undoAvailable: false }));
  expect(reads()).toBeGreaterThan(before);
  expect(buttons(tree, 'Back up now')[0].props.disabled).toBeFalsy();
  act(() => tree.unmount());
});

it('asks for a backup folder after a restore on a phone that has none', async () => {
  const { restoreKeepingSafetyCopy } = jest.requireMock('@/lib/safetyCopy');
  const { showAlert } = jest.requireMock('@/components/AppDialog');
  const { pickBackupFolder } = jest.requireMock('@/lib/localBackup');
  const { pickSnapshot } = jest.requireMock('@/lib/backupImport');
  pickSnapshot.mockResolvedValue({ exportedAt: '2026-10-01T00:00:00Z' });
  restoreKeepingSafetyCopy.mockResolvedValue({ skippedColumns: [], undoAvailable: true });
  const tree = await render();
  const row = tree.root.find(
    (n) => n.props.label === 'Restore from file' && typeof n.props.onPress === 'function'
  );
  await act(async () => row.props.onPress());
  await act(async () => tree.root.findByType(RestorePreviewSheet).props.onRestore());
  const done = showAlert.mock.calls.find((call: unknown[]) => call[0] === 'Restore complete');
  expect(done[1]).toContain('no backup folder yet');
  await act(async () => done[2].find((b: { text: string }) => b.text === 'Choose folder').onPress());
  expect(pickBackupFolder).toHaveBeenCalled();
  act(() => tree.unmount());
});
