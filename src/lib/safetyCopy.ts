import { File, Paths } from 'expo-file-system';
import { getDb, type AppDb } from '@/db/client';
import { newId } from '@/lib/id';
import {
  buildBackupSnapshotOn,
  restoreFromSnapshotOn,
  BackupSnapshot,
  DeletedRow,
  RestoreResult,
  RESTORE_RECOVERY_KEY,
} from './backup';
import { errorMessage } from '@/lib/errorMessage';

/**
 * A way back from every restore: current data is first saved to one app-private file, not the backup folder.
 * Undo keeps a copy too. The new copy is *pending* and replaces the old one only after the restore succeeds.
 */

const COPY_NAME = 'yume-safety-copy.json';
const PENDING_NAME = 'yume-safety-copy.pending.json';
const ALTERNATE_PENDING_NAME = 'yume-safety-copy.alternate.pending.json';

interface SafetyCopyFile {
  version: 1;
  restoreId?: string;
  /** When the copy was taken — i.e. just before that restore. */
  savedAt: string;
  transactions: number;
  accounts: number;
  snapshot: BackupSnapshot;
  /** The Recently deleted list of that moment. Backups never hold it; copies from before this have none. */
  recentlyDeleted?: DeletedRow[];
}

export interface SafetyCopyInfo {
  savedAt: string;
  transactions: number;
  accounts: number;
}

/** Thrown when the current data couldn't be saved as a safety copy — nothing has been replaced. */
export class SafetyCopyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SafetyCopyError';
  }
}

const copyFile = () => new File(Paths.document, COPY_NAME);
const pendingFiles = () =>
  [PENDING_NAME, ALTERNATE_PENDING_NAME].map((name) => new File(Paths.document, name));
type CommittedPending = { file: File; copy: SafetyCopyFile };

function removeIfPresent(file: File): void {
  try {
    if (file.exists) file.delete();
  } catch {
    // best effort — a leftover pending file is replaced by the next restore anyway
  }
}

/**
 * Restores `snapshot` after keeping current data as the safety copy; throws SafetyCopyError (nothing changed)
 * if it can't be saved, unless `withoutCopy`. Only a restore with a new recovery copy offers Undo.
 */
export async function restoreKeepingSafetyCopy(
  snapshot: BackupSnapshot,
  opts: { withoutCopy?: boolean } = {}
): Promise<RestoreResult & { undoAvailable: boolean }> {
  const db = await getDb();
  return db.exclusiveAsync(async (xdb) => {
    if (opts.withoutCopy) {
      // Preserve the older recovery marker without opening or replacing its pending file.
      const marker = await readRecoveryMarker(xdb);
      return {
        ...(await restoreFromSnapshotOn(xdb, snapshot, {
          recoveryId: marker?.value,
          recoverPurchases: true,
        })),
        undoAvailable: false,
      };
    }
    const pending = await readCommittedPending(xdb).catch((error: unknown) => {
      throw new SafetyCopyError(errorMessage(error));
    });
    return restoreWithCopyOn(xdb, snapshot, pending);
  });
}

const readRecoveryMarker = (db: AppDb) =>
  db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [RESTORE_RECOVERY_KEY]);

async function readCommittedPending(db: AppDb): Promise<CommittedPending | null> {
  const files = pendingFiles().filter((file) => file.exists);
  if (!files.length) return null;
  const marker = await readRecoveryMarker(db);
  if (!marker) return null;
  let readFailure: unknown;
  for (const file of files) {
    try {
      const copy = await readCopy(file, { propagateReadFailure: true });
      if (copy?.restoreId === marker.value) return { file, copy };
    } catch (error) {
      readFailure ??= error;
    }
  }
  if (readFailure !== undefined) throw readFailure;
  return null;
}

async function restoreWithCopyOn(
  db: AppDb,
  snapshot: BackupSnapshot,
  committed: CommittedPending | null,
  opts: { source?: 'safety-copy'; recentlyDeleted?: DeletedRow[] } = {}
): Promise<RestoreResult & { undoAvailable: boolean }> {
  // A failed move can leave the active recovery in either slot. Keep it until the next restore commits.
  const nextName = committed?.file.name === PENDING_NAME ? ALTERNATE_PENDING_NAME : PENDING_NAME;
  const nextPending = new File(Paths.document, nextName);
  removeIfPresent(nextPending);
  const restoreId = newId();
  try {
    const current = await buildBackupSnapshotOn(db);
    const payload: SafetyCopyFile = {
      version: 1,
      restoreId,
      savedAt: new Date().toISOString(),
      transactions: current.tables.transactions?.length ?? 0,
      accounts: current.tables.accounts?.length ?? 0,
      snapshot: current,
      recentlyDeleted: await db.getAllAsync<DeletedRow>(
        'SELECT id, snapshot, deleted_at FROM deleted_entries'
      ),
    };
    await writeVerified(nextPending, payload);
  } catch (e) {
    removeIfPresent(nextPending);
    throw new SafetyCopyError(errorMessage(e));
  }

  let result: RestoreResult;
  try {
    result = await restoreFromSnapshotOn(db, snapshot, {
      recoveryId: restoreId,
      source: opts.source,
      recentlyDeleted: opts.recentlyDeleted,
      recoverPurchases: opts.source !== 'safety-copy',
    });
  } catch (e) {
    // Keep the pending file if the commit result is uncertain. The database marker decides whether it is usable.
    const marker = await readRecoveryMarker(db).catch(() => undefined);
    if (marker !== undefined && marker?.value !== restoreId) removeIfPresent(nextPending);
    throw e;
  }

  if (committed) removeIfPresent(committed.file);
  try {
    await nextPending.move(copyFile(), { overwrite: true });
  } catch (e) {
    // The marker was committed with the restore. A recovery read can use the pending file directly.
    console.warn('Safety copy could not be moved after restore:', e);
  }
  return { ...result, undoAvailable: true };
}

/**
 * The data as it was just before the one-time move of loans to whole rupees, kept in one app-private file (its own, so it
 * never stands in for a restore's recovery copy). Throws if it can't be saved; the move then waits for the next run.
 */
export async function keepCopyBeforeLoanRounding(): Promise<void> {
  const file = new File(Paths.document, 'yume-before-loan-rounding.json');
  const db = await getDb();
  const snapshot = await db.exclusiveAsync((xdb) => buildBackupSnapshotOn(xdb));
  const pending = new File(Paths.document, 'yume-before-loan-rounding.pending.json');
  removeIfPresent(pending);
  try {
    await writeVerified(pending, { savedAt: new Date().toISOString(), snapshot });
    await pending.move(file, { overwrite: true });
  } finally {
    // Expo updates the File URI after a successful move. Only remove the staging path.
    removeIfPresent(new File(Paths.document, 'yume-before-loan-rounding.pending.json'));
  }
}

async function writeVerified(file: File, payload: unknown) {
  const json = JSON.stringify(payload);
  file.create();
  await file.write(json);
  if ((await file.text()) !== json)
    throw new Error('The recovery snapshot couldn’t be verified. Nothing was changed.');
}

async function readCopy(
  file = copyFile(),
  opts: { propagateReadFailure?: boolean } = {}
): Promise<SafetyCopyFile | null> {
  if (!file.exists) return null;
  let contents: string;
  try {
    contents = await file.text();
  } catch (error) {
    // Reusing this slot while it is temporarily unreadable could overwrite the only committed copy.
    if (opts.propagateReadFailure) throw error;
    return null;
  }
  try {
    const parsed = JSON.parse(contents) as SafetyCopyFile;
    if (parsed?.version !== 1 || !parsed.snapshot?.tables || typeof parsed.savedAt !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

async function recovery(db: AppDb) {
  const pending = await readCommittedPending(db);
  if (pending) return { pending, copy: pending.copy };
  const marker = await readRecoveryMarker(db);
  const copy = await readCopy();
  if (marker && copy?.restoreId !== marker.value)
    throw new Error('The matching recovery snapshot is missing or damaged. Can’t undo this restore.');
  return { pending: null, copy };
}

/** What the saved recovery copy holds — it can predate an older restore; null when there isn't one. */
export async function getSafetyCopyInfo(): Promise<SafetyCopyInfo | null> {
  const db = await getDb();
  const copy = await db.exclusiveAsync(async (xdb) => (await recovery(xdb)).copy, {
    readOnly: true,
  });
  return copy ? { savedAt: copy.savedAt, transactions: copy.transactions, accounts: copy.accounts } : null;
}

/**
 * Puts back the saved recovery snapshot. Itself a restore, so the
 * data it replaces becomes the new safety copy (undo can be undone).
 */
export async function undoLastRestore(): Promise<RestoreResult & { undoAvailable: boolean }> {
  const db = await getDb();
  return db.exclusiveAsync(async (xdb) => {
    const { pending, copy } = await recovery(xdb);
    if (!copy) throw new Error('There is no earlier data to put back.');
    return restoreWithCopyOn(xdb, copy.snapshot, pending, {
      source: 'safety-copy',
      recentlyDeleted: copy.recentlyDeleted,
    });
  });
}
