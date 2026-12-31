import { DURATIONS } from '@/lib/motionTimings';
import { pickSnapshot, previewSnapshot } from '@/lib/backupImport';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useCallback, useState } from 'react';
import { router } from 'expo-router';
import { shareTempFile } from '@/lib/shareTempFile';
import { buildBackupSnapshot, BackupSnapshot, RestoreResult, isTooLargeForBackup } from '@/lib/backup';
import { RestorePreview } from './RestorePreviewSheet';
import {
  restoreKeepingSafetyCopy,
  undoLastRestore,
  getSafetyCopyInfo,
  SafetyCopyError,
  SafetyCopyInfo,
} from '@/lib/safetyCopy';
import {
  pickBackupFolder,
  forgetBackupFolder,
  writeLocalBackupNow,
  queueLocalBackup,
  listLocalBackups,
  localBackupNeedsReview,
  latestBackup,
  readLocalBackup,
  LocalBackupFile,
} from '@/lib/localBackup';
import {
  adoptBackupFolder,
  getLocalBackupFolderUri,
  getLastLocalBackupAt,
  getBackupFrequency,
  setBackupFrequency,
  getLastLocalBackupResult,
  getLastOffPhoneCopyAt,
  setLastOffPhoneCopyAt,
  setLastLocalBackupResult,
  BackupFrequency,
  BackupOutcome,
} from '@/db/settings';
import { resyncAfterRestore } from '@/lib/restoreSync';
import { authenticate } from '@/lib/appLock';
import { errorMessage } from '@/lib/errorMessage';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { showAlert } from '@/components/AppDialog';
import { NO_FOLDER_AFTER_RESTORE, skippedNote } from './restoreNotes';
import { backupStatus, formatWhen } from './backupStatus';
import { useAppLock } from '@/lib/AppLockContext';

/**
 * Backup & restore's data and actions: the chosen folder and the backups in it, the last result, and everything the
 * page can do with them. One action runs at a time (`busy` names it); a restore waits in `pending` on the preview sheet.
 */
export function useBackup() {
  const { lockEnabled } = useAppLock();
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const [localFolderUri, setLocalFolderUri] = useState<string | null>(null);
  const [lastLocalBackup, setLastLocalBackup] = useState<string | null>(null);
  const [localResult, setLocalResult] = useState<BackupOutcome | null>(null);
  const [offPhoneCopyAt, setOffPhoneCopyAt] = useState<string | null>(null);
  const [folderNeedsReview, setFolderNeedsReview] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);
  const [frequency, setFrequency] = useState<BackupFrequency>('daily');
  const [busy, setBusy] = useState<string | null>(null);
  const [doneLabel, setDoneLabel] = useState<string | null>(null);
  // The saved recovery copy may predate an earlier restore if the latest restore could not keep one.
  // Show its saved date rather than claiming it always undoes the latest restore.
  const [safetyInfo, setSafetyInfo] = useState<SafetyCopyInfo | null>(null);
  const [safetyUnavailable, setSafetyUnavailable] = useState(false);
  // The backup files in the chosen folder, newest first.
  const [files, setFiles] = useState<LocalBackupFile[] | null>(null);
  // The one the status card is about: not simply the first readable file, which a wrong clock may have dated ahead.
  const [latestFile, setLatestFile] = useState<LocalBackupFile | null>(null);
  // A restore waiting on the preview sheet, and whether it's running.
  const [pending, setPending] = useState<{
    snapshot: BackupSnapshot;
    preview: RestorePreview;
    folderUri?: string;
  } | null>(null);
  const [restoring, setRestoring] = useState(false);
  const loadData = useCallback(async () => {
    const [safety, folder, lastAt, result, freq, offPhone] = await Promise.all([
      getSafetyCopyInfo().then(
        (info) => ({ info, unavailable: false }),
        () => ({ info: null, unavailable: true })
      ),
      getLocalBackupFolderUri(),
      getLastLocalBackupAt(),
      getLastLocalBackupResult(),
      getBackupFrequency(),
      getLastOffPhoneCopyAt(),
    ]);
    setOffPhoneCopyAt(offPhone);
    let list: LocalBackupFile[] | null = null;
    let scanError: string | null = null;
    if (folder) {
      try {
        list = await listLocalBackups(folder, undefined, { reuseSummaries: true });
      } catch (error) {
        scanError = errorMessage(error);
      }
    }
    setFolderError(scanError);
    setSafetyInfo(safety.info);
    setSafetyUnavailable(safety.unavailable);
    setLocalFolderUri(folder);
    setFiles(list);
    const latest = list ? latestBackup(list, lastAt) : undefined;
    setLatestFile(latest ?? null);
    setLastLocalBackup(latest?.exportedAt ?? null);
    setLocalResult(
      latest && result?.ok ? { ...result, sizeBytes: latest.sizeBytes } : result?.ok ? null : result
    );
    setFolderNeedsReview(localBackupNeedsReview(latest, lastAt));
    setFrequency(freq);
  }, []);
  // `loaded` keeps the unloaded default `!localFolderUri` from briefly showing the "choose a folder"
  // call-to-action to someone with a folder configured; `loadError` says so if the settings can't be read.
  const { loaded, hasData, loadError, reload: load } = useScreenLoad(loadData, { skipWhenUnchanged: false });

  const run = async (label: string, fn: () => Promise<void>, opts?: { confirm?: boolean }) => {
    let ran = false;
    await runAction(async () => {
      ran = true;
      setBusy(label);
      try {
        await fn();
        // A brief "done" checkmark (PrimaryButton `done`), wired only to `backup-now-local` (see
        // `opts.confirm` below), not every button this helper runs.
        if (opts?.confirm) {
          setDoneLabel(label);
          await new Promise((resolve) => setTimeout(resolve, DURATIONS.done));
          setDoneLabel(null);
        }
      } catch (e) {
        showAlert('Something went wrong', errorMessage(e));
      } finally {
        setBusy(null);
      }
    });
    // Outside the lock: reading a big folder again takes a moment, and a tap on the dialog this action opened ("Keep
    // current data") must not be dropped while it does.
    if (ran) await load();
  };

  const onChangeFrequency = (f: BackupFrequency) =>
    run('frequency', async () => setBackupFrequency(f).then(() => setFrequency(f)));

  // An export is the whole ledger in plain text: with the app lock on, it takes the phone's own unlock first.
  const unlockedForExport = async () => !lockEnabled || (await authenticate().catch(() => false));

  const exportJsonLocally = () =>
    run('export-json', async () => {
      if (!(await unlockedForExport())) return;
      const snapshot = await buildBackupSnapshot();
      const json = JSON.stringify(snapshot);
      if (isTooLargeForBackup(new TextEncoder().encode(json).length))
        throw new Error('This backup exceeds the restore size limit. No file was shared.');
      await shareTempFile(`yume-backup-${Date.now()}.json`, json, {
        mimeType: 'application/json',
      });
      // Android doesn't say where a shared file went, or whether it went at all, so only the person can.
      showAlert(
        'Is the copy off this phone?',
        'Say yes if you sent it somewhere else, like Drive, email or a computer. Yume then knows your data would survive losing this phone.',
        [
          { text: 'No', style: 'cancel' },
          {
            text: 'Yes',
            onPress: () => {
              setLastOffPhoneCopyAt(snapshot.exportedAt)
                .then(load)
                .catch((e) => showAlert('Couldn’t note the copy', errorMessage(e)));
            },
          },
        ]
      );
    });

  const restoreFromFile = () =>
    run('restore-file', async () => {
      const snapshot = await pickSnapshot();
      if (!snapshot) return;
      await confirmAndRestore(snapshot);
    });

  // A restore replaces every table, so all loaded screen state is stale; each screen reloads via
  // useFocusEffect, so bouncing to Home lets the rest pick up new data as tabs are visited.
  // Back to the Home already underneath, not a second copy of the tabs stacked on Backup.
  const goHome = () => router.dismissTo('/');

  /**
   * Puts back the pre-restore data (lib/safetyCopy.ts) after one more confirmation; shared by the "Undo
   * restore" button on the completion message and the saved recovery snapshot card.
   */
  const confirmUndo = () =>
    showAlert(
      'Put back your earlier data?',
      'This replaces what’s in the app now with the recovery snapshot. Check its date first: it may be from an earlier restore. What’s here now is kept as a new snapshot.',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => void load() },
        {
          text: 'Put back',
          style: 'destructive',
          onPress: () =>
            runAction(async () => {
              setBusy('undo-restore');
              try {
                await undoLastRestore();
                void resyncAfterRestore();
                showAlert('Data put back', 'The saved recovery snapshot has been restored.', [
                  { text: 'OK', onPress: goHome },
                ]);
              } catch (e) {
                showAlert('Couldn’t put your data back', errorMessage(e));
              } finally {
                setBusy(null);
                await load();
              }
            }),
        },
      ]
    );

  /** Shows the restore preview for a backup; the sheet's Restore does the rest. */
  const confirmAndRestore = async (snapshot: BackupSnapshot, folderUri?: string) => {
    setPending({ snapshot, folderUri, preview: await previewSnapshot(snapshot) });
  };

  const choosePickFolder = () =>
    run('pick-folder', async () => {
      const uri = await pickBackupFolder();
      if (!uri) return;
      const existing = await listLocalBackups(uri);
      const latest = existing.find((file) => file.summary);
      const startFolderBackups = async () => {
        if (!(await unlockedForExport())) return;
        await queueLocalBackup(async () => {
          await writeLocalBackupNow(uri, { preserveExisting: true, adopt: true });
        });
      };
      if (existing.length) {
        showAlert(
          'Backups found in this folder',
          latest
            ? `Latest backup: ${latest.exportedAt ? formatWhen(latest.exportedAt) : 'date unknown'} · ${latest.summary!.entries} ${latest.summary!.entries === 1 ? 'entry' : 'entries'}. Review it before replacing your app data, or keep your current data and start backing it up here.`
            : 'Backup files exist, but none could be validated. They will be kept if you back up your current data here.',
          [
            { text: 'Cancel', style: 'cancel' },
            ...(latest
              ? [
                  {
                    text: 'Review latest backup',
                    onPress: () =>
                      void run('review-backup', async () => {
                        await confirmAndRestore(await readLocalBackup(latest.uri), uri);
                      }),
                  },
                ]
              : []),
            { text: 'Keep current data', onPress: () => void run('pick-folder', startFolderBackups) },
          ]
        );
      } else {
        await startFolderBackups();
      }
    });

  /** Everything after a restore succeeds: re-sync, then say so — offering Undo when a safety copy is in place. */
  const finishRestore = ({
    wishlistNotice,
    skippedColumns,
    emptiedTables = [],
    undoAvailable,
    folderSaved = true,
    hasFolder = true,
  }: RestoreResult & { undoAvailable: boolean; folderSaved?: boolean; hasFolder?: boolean }) => {
    // Everything scheduled outside the DB still describes pre-restore data: loan due reminders, the
    // reminder schedule, and home-screen widgets. Best-effort; the restore already succeeded.
    void resyncAfterRestore();
    const note =
      (wishlistNotice ? '\n\n' + wishlistNotice : '') +
      (skippedColumns.length > 0 ? '\n\n' + skippedNote(skippedColumns) : '');
    // An older backup has no section for something added since: what was here is gone, so say what.
    const emptiedNote =
      emptiedTables.length > 0
        ? `\n\nThis backup is from an older version and had nothing for: ${emptiedTables
            .map((t) => t.replace(/_/g, ' '))
            .join(', ')}. Those are now empty.`
        : '';
    const folderNote = folderSaved
      ? ''
      : '\n\nYour data is restored, but backup folder settings couldn’t be saved. Choose the folder again in Backup & restore.';
    const chooseNote = hasFolder ? '' : `\n\n${NO_FOLDER_AFTER_RESTORE}`;
    showAlert(
      'Restore complete',
      undoAvailable
        ? `Your data has been restored.${note}${emptiedNote}${folderNote}${chooseNote}\n\nNot what you expected? You can put back your data from before this restore.`
        : `Your data has been restored.${note}${emptiedNote}${folderNote}${chooseNote}`,
      [
        ...(undoAvailable ? [{ text: 'Undo restore', onPress: confirmUndo }] : []),
        ...(hasFolder ? [] : [{ text: 'Choose folder', onPress: () => void choosePickFolder() }]),
        { text: 'OK', onPress: goHome },
      ]
    );
  };

  const restorePending = () =>
    runAction(async () => {
      if (!pending) return;
      const { snapshot, folderUri } = pending;
      if (folderUri && !(await unlockedForExport())) return;
      const adoptFolder = async () => {
        if (!folderUri) return true;
        try {
          await adoptBackupFolder(folderUri, snapshot.exportedAt);
          return true;
        } catch (error) {
          console.warn('Backup folder settings could not be saved after restore:', error);
          return false;
        }
      };
      setRestoring(true);
      try {
        const result = await restoreKeepingSafetyCopy(snapshot);
        const folderSaved = await adoptFolder();
        setPending(null);
        finishRestore({ ...result, folderSaved, hasFolder: !!(folderUri || localFolderUri) });
        // Not awaited: reading a big folder again must not hold the lock and drop a tap on the dialog just shown.
        void load();
      } catch (e) {
        setPending(null);
        if (!(e instanceof SafetyCopyError)) {
          showAlert('Something went wrong', errorMessage(e));
          return;
        }
        // The copy couldn't be saved (usually a full phone) and nothing is replaced yet; proceed only if the
        // user accepts having no way back. Cancel is the default.
        showAlert(
          'Couldn’t keep a copy of your current data',
          `${e.message}

Restore anyway? Your current data would be replaced with no way back.`,
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Restore anyway',
              style: 'destructive',
              onPress: () =>
                runAction(async () => {
                  setBusy('restore-anyway');
                  try {
                    const result = await restoreKeepingSafetyCopy(snapshot, { withoutCopy: true });
                    const folderSaved = await adoptFolder();
                    finishRestore({ ...result, folderSaved, hasFolder: !!(folderUri || localFolderUri) });
                    void load();
                  } catch (err) {
                    showAlert('Something went wrong', errorMessage(err));
                  } finally {
                    setBusy(null);
                  }
                }),
            },
          ]
        );
      } finally {
        setRestoring(false);
      }
    });

  const backupNowLocal = () =>
    run(
      'backup-now-local',
      () =>
        queueLocalBackup(async () => {
          if (!localFolderUri) return;
          try {
            const scannedFiles = await listLocalBackups(localFolderUri, Infinity);
            const lastAt = await getLastLocalBackupAt();
            const { sizeBytes } = await writeLocalBackupNow(localFolderUri, {
              preserveExisting: localBackupNeedsReview(latestBackup(scannedFiles, lastAt), lastAt),
              scannedFiles,
            });
            await setLastLocalBackupResult({ at: new Date().toISOString(), ok: true, sizeBytes });
          } catch (e) {
            await setLastLocalBackupResult({
              at: new Date().toISOString(),
              ok: false,
              error: errorMessage(e),
            });
            throw e;
          }
        }),
      { confirm: true }
    );

  const forgetFolder = () =>
    showAlert(
      'Forget this backup folder?',
      'Automatic backups stop until you pick a folder again. Backup files already in it stay where they are.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Forget folder',
          style: 'destructive',
          onPress: () =>
            void run('forget-folder', async () => {
              await forgetBackupFolder();
            }),
        },
      ]
    );

  const restoreFile = (file: LocalBackupFile) =>
    run('restore-local', async () => {
      await confirmAndRestore(
        await readLocalBackup(file.uri),
        folderNeedsReview ? (localFolderUri ?? undefined) : undefined
      );
    });

  const status = backupStatus({
    folder: localFolderUri,
    lastAt: lastLocalBackup,
    outcome: folderError ? { at: new Date().toISOString(), ok: false, error: folderError } : localResult,
    frequency,
    existingOnly: folderNeedsReview,
    now: new Date(),
  });
  return {
    status,
    offPhoneCopyAt,
    files: files ?? [],
    latestFile,
    hasFolder: !!localFolderUri,
    folderError,
    frequency,
    busy,
    doneLabel,
    safetyInfo,
    safetyUnavailable,
    pending,
    cancelPending: () => setPending(null),
    restoring,
    loaded,
    hasData,
    loadError,
    load,
    onChangeFrequency,
    exportJsonLocally,
    restoreFromFile,
    confirmUndo,
    restorePending,
    choosePickFolder,
    backupNowLocal,
    forgetFolder,
    restoreFile,
  };
}
