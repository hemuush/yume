import { File, type FileInfo } from 'expo-file-system';
import { StorageAccessFramework } from 'expo-file-system/legacy';
import {
  buildBackupSnapshot,
  BackupSnapshot,
  BackupSummary,
  summarizeSnapshot,
  isTooLargeForBackup,
} from './backup';
import { toLocalIsoDate } from './date';
import { withoutRelock } from './appLock';
import {
  getLocalBackupFolderUri,
  setLocalBackupFolderUri,
  getLastLocalBackupAt,
  setLastLocalBackupAt,
  adoptBackupFolder,
  getBackupFrequency,
  BACKUP_FREQUENCY_MS,
  BackupFrequency,
  setLastLocalBackupResult,
} from '@/db/settings';
import { errorMessage } from '@/lib/errorMessage';

/**
 * Opens Android's folder picker once; the returned URI is a persistent grant Yume can keep writing into.
 * Returns null if the user cancels. The caller scans the folder before saving it.
 */
export async function pickBackupFolder(): Promise<string | null> {
  const result = await withoutRelock(() => StorageAccessFramework.requestDirectoryPermissionsAsync());
  if (!result.granted) return null;
  return result.directoryUri;
}

export async function forgetBackupFolder(): Promise<void> {
  await setLocalBackupFolderUri(null);
}

// One file per calendar day, not per backup run — no extension here (see
// below), and named by date only rather than a full timestamp.
function backupFilename(dateIso: string): string {
  return `yume-backup-${dateIso}`;
}

// Android may add a ".json" extension to the name, and a " (1)" when a name is taken.
const BACKUP_NAME = /^yume-backup-(\d{4}-\d{2}-\d{2})(?: \(\d+\))?(?:\.json)?$/;

/** The file name at the end of a storage URI (after the last "/" and ":"), or null if the URI doesn't decode. */
function backupBaseName(uri: string): string | null {
  try {
    const decoded = decodeURIComponent(uri);
    const afterSlash = decoded.slice(decoded.lastIndexOf('/') + 1);
    return afterSlash.slice(afterSlash.lastIndexOf(':') + 1);
  } catch {
    return null;
  }
}

/**
 * The day a backup is for, read from the file's own name (last part of its URI), or null if not ours.
 * Name only: a folder called "yume-backup-…" would otherwise claim every file in it. Exported for tests.
 */
export function backupFileDate(uri: string): string | null {
  const name = backupBaseName(uri);
  if (name === null) return null;
  const day = BACKUP_NAME.exec(name)?.[1];
  if (
    day &&
    !Number.isNaN(Date.parse(`${day}T00:00:00Z`)) &&
    new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day
  )
    return day;
  const timestamp = /^yume-backup-(\d{13})(?: \(\d+\))?(?:\.json)?$/.exec(name)?.[1];
  return timestamp ? toLocalIsoDate(new Date(Number(timestamp))) : null;
}

/** The " (1)" Android adds when a name is taken, as a number; 0 for the first file of that name. */
const copyNumber = (uri: string): number =>
  Number(/ \((\d+)\)(?:\.json)?$/.exec(backupBaseName(uri) ?? '')?.[1] ?? 0);

/** Our backup files among `uris`, oldest first: by the day in the name, then a " (1)" copy after its original. */
function backupFilesOldestFirst(uris: string[]): string[] {
  return uris
    .map((uri) => ({ uri, date: backupFileDate(uri) }))
    .filter((f): f is { uri: string; date: string } => f.date !== null)
    .sort((a, b) => (a.date === b.date ? copyNumber(a.uri) - copyNumber(b.uri) : a.date < b.date ? -1 : 1))
    .map((f) => f.uri);
}

/** A string's size as stored on disk (UTF-8), not its character count — ₹ and emoji take several bytes. */
const byteLength = (text: string): number => new TextEncoder().encode(text).length;

// Days of local backups kept (one per calendar day, ~two weeks); older files are pruned after each write
// so the folder stays bounded. Yesterday's file always survives, covering "today's data got corrupted".
const KEEP_DAILY_BACKUPS = 14;
let summaryCache = new Map<string, { fingerprint: string; file: LocalBackupFile }>();

function backupFileInfo(uri: string): FileInfo | undefined {
  try {
    return new File(uri).info();
  } catch {
    return undefined;
  }
}

function backupFingerprint(info: FileInfo | undefined): string | undefined {
  const { size, modificationTime } = info ?? {};
  if (info?.exists && size && size > 0 && modificationTime && modificationTime > 0)
    return `${size}:${modificationTime}`;
  return undefined;
}

async function readBackupText(uri: string, info: FileInfo | undefined) {
  const tooLarge = () => new Error('This file is too large to be a Yume backup.');
  if (isTooLargeForBackup(info?.size)) throw tooLarge();
  const content = await StorageAccessFramework.readAsStringAsync(uri);
  if (isTooLargeForBackup(content.length)) throw tooLarge();
  const sizeBytes = byteLength(content);
  if (isTooLargeForBackup(sizeBytes)) throw tooLarge();
  return { content, sizeBytes };
}

/**
 * Retention uses filename dates after the writer verifies the existing managed files.
 * A file that appeared during the write is left for a future run to inspect.
 */
async function pruneOldLocalBackups(
  directoryUri: string,
  inspected: string[],
  newFile: string
): Promise<void> {
  try {
    const uris = await StorageAccessFramework.readDirectoryAsync(directoryUri);
    const inspectedUris = new Set(inspected);
    const backups = backupFilesOldestFirst(uris).filter((uri) => BACKUP_NAME.test(backupBaseName(uri) ?? ''));
    for (const uri of backups.slice(0, Math.max(0, backups.length - KEEP_DAILY_BACKUPS))) {
      if (uri !== newFile && inspectedUris.has(uri)) {
        await StorageAccessFramework.deleteAsync(uri).catch(() => {});
      }
    }
  } catch {
    // folder listing failed — nothing to prune, and not worth surfacing
  }
}

/**
 * Writes a snapshot to the chosen folder, replacing today's file (SAF would otherwise create "(1)" copies).
 * Old file deleted only AFTER the new one is fully written; a partial new file is removed. Throws on failure.
 */
export async function writeLocalBackupNow(
  directoryUri: string,
  options?: { preserveExisting?: boolean; scannedFiles?: LocalBackupFile[]; adopt?: boolean }
): Promise<{ sizeBytes: number }> {
  const snapshot = await buildBackupSnapshot();
  const json = JSON.stringify(snapshot);
  const today = toLocalIsoDate(new Date());
  const filename = backupFilename(today);
  const sizeBytes = byteLength(json);
  if (isTooLargeForBackup(sizeBytes))
    throw new Error('Backup exceeds the restore size limit. Existing files were kept.');

  const existing = await StorageAccessFramework.readDirectoryAsync(directoryUri);
  const scanned = options?.scannedFiles;
  const scannedUris = new Set(scanned?.map((file) => file.uri));
  const managed = existing.filter(
    (uri) => BACKUP_NAME.test(backupBaseName(uri) ?? '') && backupFileDate(uri)
  );
  const preserveExisting =
    options?.preserveExisting ||
    (scanned
      ? scanned.some((file) => !file.summary) || managed.some((uri) => !scannedUris.has(uri))
      : (await scanLocalBackups(managed)).some((file) => !file.summary));
  const sameDay = preserveExisting ? [] : managed.filter((uri) => backupFileDate(uri) === today);

  const fileUri = await StorageAccessFramework.createFileAsync(directoryUri, filename, 'application/json');
  if (existing.includes(fileUri)) throw new Error('Choose a folder that can create a separate backup file.');
  try {
    await StorageAccessFramework.writeAsStringAsync(fileUri, json);
    const { content } = await readBackupText(fileUri, backupFileInfo(fileUri));
    if (content !== json) throw new Error('Backup verification failed. Existing backups were kept.');
  } catch (e) {
    await StorageAccessFramework.deleteAsync(fileUri).catch(() => {});
    throw e;
  }
  for (const uri of sameDay) {
    if (uri !== fileUri) await StorageAccessFramework.deleteAsync(uri).catch(() => {});
  }
  if (options?.adopt) await adoptBackupFolder(directoryUri, snapshot.exportedAt, sizeBytes);
  else await setLastLocalBackupAt(snapshot.exportedAt);
  if (!preserveExisting) await pruneOldLocalBackups(directoryUri, managed, fileUri);
  return { sizeBytes };
}

/**
 * Whether a periodic backup is due. Daily = once per local calendar day, not 20 hours since the last one
 * (that skipped days opened only in the morning). Weekly/monthly are elapsed windows; a last backup dated ahead of now
 * (the phone's clock was wrong and has been put right) is due, or none would run until that date. Exported for tests.
 */
export function isLocalBackupDue(
  lastBackupIso: string | null,
  frequency: BackupFrequency,
  now: Date
): boolean {
  if (!lastBackupIso) return true;
  const last = new Date(lastBackupIso);
  // A damaged record can't say when the last one was; without this a weekly or monthly backup would never run again.
  if (Number.isNaN(last.getTime())) return true;
  if (frequency === 'daily') return toLocalIsoDate(last) !== toLocalIsoDate(now);
  const elapsed = now.getTime() - last.getTime();
  return elapsed < 0 || elapsed >= BACKUP_FREQUENCY_MS[frequency];
}

/**
 * When the next automatic backup will run, as a phrase for the Backup screen ("Next backup tomorrow"); null if
 * there has never been one. Mirrors isLocalBackupDue: daily is the next calendar day, the others an elapsed window.
 */
export function nextLocalBackupLabel(
  lastBackupIso: string | null,
  frequency: BackupFrequency,
  now: Date
): string | null {
  if (!lastBackupIso) return null;
  if (isLocalBackupDue(lastBackupIso, frequency, now)) return 'Next backup when you open Yume';
  if (frequency === 'daily') return 'Backs up when you open Yume tomorrow';
  const due = new Date(new Date(lastBackupIso).getTime() + BACKUP_FREQUENCY_MS[frequency]);
  return `Backs up when you open Yume on or after ${due.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
}

// The run in progress, if any — cold start and the app coming to the
// foreground can both ask at once, and two runs would write today's file twice.
let runningBackup: Promise<void> | null = null;
let backupQueue = Promise.resolve();

/** Serialize folder checks, snapshots, writes and result updates across manual and automatic backups. */
export function queueLocalBackup<T>(backup: () => Promise<T>): Promise<T> {
  const pending = backupQueue.then(backup);
  backupQueue = pending.then(
    () => undefined,
    () => undefined
  );
  return pending;
}

/**
 * Best-effort periodic backup if a folder is chosen and one is due (isLocalBackupDue); run on cold start and
 * on foreground (Android keeps Yume alive for days). Never throws; outcome is recorded for the Backup screen.
 */
export function runLocalBackupIfDue(): Promise<void> {
  runningBackup ??= queueLocalBackup(backUpIfDue).finally(() => {
    runningBackup = null;
  });
  return runningBackup;
}

async function backUpIfDue(): Promise<void> {
  try {
    const directoryUri = await getLocalBackupFolderUri();
    if (!directoryUri) return;

    const lastBackup = await getLastLocalBackupAt();
    const frequency = await getBackupFrequency();
    // Not due by this phone's own record: skip reading the folder, which parses every backup file in it.
    if (!isLocalBackupDue(lastBackup, frequency, new Date())) return;
    const files = await listLocalBackups(directoryUri, Infinity);
    const latest = latestBackup(files, lastBackup);
    // A newer file may belong to another install. Never overwrite it automatically.
    if (localBackupNeedsReview(latest, lastBackup)) {
      throw new Error(
        'Existing backups need review. Open Backup & restore and review the latest backup before backing up this app’s data.'
      );
    }
    if (!isLocalBackupDue(latest?.exportedAt ?? null, frequency, new Date())) return;

    const { sizeBytes } = await writeLocalBackupNow(directoryUri, {
      scannedFiles: files,
    });
    await setLastLocalBackupResult({ at: new Date().toISOString(), ok: true, sizeBytes });
  } catch (e) {
    await setLastLocalBackupResult({
      at: new Date().toISOString(),
      ok: false,
      error: errorMessage(e),
    }).catch(() => {});
  }
}

/** One backup file in the chosen folder, for Backup & Restore's list. */
export interface LocalBackupFile {
  uri: string;
  /** The backup's own export time (ISO), or null if the file couldn't be read. */
  exportedAt: string | null;
  sizeBytes: number;
  /** Null when the file couldn't be read as a Yume backup. */
  summary: BackupSummary | null;
}

/**
 * The newest readable backup in a newest-first list. Once this phone has backed up here, a file named for a day still
 * to come is passed over: it was made while a clock was ahead, today's backup never replaces it, and counting it as
 * newer data would stop automatic backups until that day.
 */
export function latestBackup(
  files: LocalBackupFile[],
  lastBackup: string | null
): LocalBackupFile | undefined {
  const today = toLocalIsoDate(new Date());
  return files.find((file) => file.summary && !(lastBackup && (backupFileDate(file.uri) ?? '') > today));
}

export function localBackupNeedsReview(latest: LocalBackupFile | undefined, lastBackup: string | null) {
  return (
    !!latest &&
    (!latest.exportedAt ||
      !lastBackup ||
      !Number.isFinite(Date.parse(lastBackup)) ||
      Date.parse(latest.exportedAt) > Date.parse(lastBackup))
  );
}

/** Display scans can reuse unchanged summaries. Restore and overwrite decisions inspect fresh contents. */
export async function listLocalBackups(
  directoryUri: string,
  limit = KEEP_DAILY_BACKUPS,
  { reuseSummaries = false }: { reuseSummaries?: boolean } = {}
): Promise<LocalBackupFile[]> {
  // An inaccessible folder is an error, not an empty folder that is safe to overwrite.
  const uris = await StorageAccessFramework.readDirectoryAsync(directoryUri);
  const files = await scanLocalBackups(uris, reuseSummaries);
  // Valid snapshots come first. Apply the display limit only after inspecting every candidate.
  return files
    .sort((a, b) => {
      if (!!a.summary !== !!b.summary) return a.summary ? -1 : 1;
      const time = (file: LocalBackupFile) =>
        Date.parse(file.exportedAt ?? `${backupFileDate(file.uri)}T00:00:00Z`);
      return time(b) - time(a) || b.uri.localeCompare(a.uri, undefined, { numeric: true });
    })
    .slice(0, limit);
}

async function scanLocalBackups(uris: string[], reuseSummaries = false): Promise<LocalBackupFile[]> {
  const backups = backupFilesOldestFirst(uris).reverse();
  const files: LocalBackupFile[] = [];
  const previousCache = summaryCache;
  const nextCache: typeof summaryCache = new Map();
  for (const [index, uri] of backups.entries()) {
    try {
      const info = backupFileInfo(uri);
      const fingerprint = index < KEEP_DAILY_BACKUPS ? backupFingerprint(info) : undefined;
      const cached = reuseSummaries && fingerprint ? previousCache.get(uri) : undefined;
      if (cached && cached.fingerprint === fingerprint) {
        nextCache.set(uri, cached);
        files.push(cached.file);
        continue;
      }
      const { content, sizeBytes } = await readBackupText(uri, info);
      const snapshot = JSON.parse(content);
      const summary = summarizeSnapshot(snapshot);
      const exportedAt =
        summary &&
        typeof snapshot?.exportedAt === 'string' &&
        Number.isFinite(Date.parse(snapshot.exportedAt))
          ? snapshot.exportedAt
          : null;
      const file = { uri, exportedAt, sizeBytes, summary };
      files.push(file);
      if (
        summary &&
        fingerprint &&
        sizeBytes === info?.size &&
        fingerprint === backupFingerprint(backupFileInfo(uri))
      ) {
        nextCache.set(uri, { file, fingerprint });
      }
    } catch {
      files.push({ uri, exportedAt: null, sizeBytes: 0, summary: null });
    }
  }
  summaryCache = nextCache;
  return files;
}

/**
 * Reads (but does not apply) one backup file — the caller confirms with
 * the user (the restore preview) before calling restoreFromSnapshot.
 */
export async function readLocalBackup(uri: string): Promise<BackupSnapshot> {
  const { content } = await readBackupText(uri, backupFileInfo(uri));
  try {
    return JSON.parse(content);
  } catch {
    // The same words the restore itself uses for a file it cannot read, not the parser's own message.
    throw new Error('This backup file is damaged or isn’t a Yume backup. Nothing was changed.');
  }
}
