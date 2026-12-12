import { ScaleButton } from '@/components/ScaleButton';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { Appear } from '@/components/Appear';
import { LoadFade } from '@/components/LoadFade';
import { Skeleton } from '@/components/Skeleton';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { useStacked } from '@/hooks/useStacked';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { File } from 'expo-file-system';
import { shareTempFile } from '@/lib/shareTempFile';
import * as DocumentPicker from 'expo-document-picker';
import {
  buildBackupSnapshot,
  BackupSnapshot,
  RestoreResult,
  summarizeSnapshot,
  getCurrentSummary,
  countEntriesSavedAfter,
  isTooLargeForBackup,
} from '@/lib/backup';
import { RestorePreviewSheet, RestorePreview } from '@/features/backup/RestorePreviewSheet';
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
  readLocalBackup,
  LocalBackupFile,
} from '@/lib/localBackup';
import {
  setLocalBackupFolderUri,
  setLastLocalBackupAt,
  getLocalBackupFolderUri,
  getLastLocalBackupAt,
  getBackupFrequency,
  setBackupFrequency,
  getLastLocalBackupResult,
  setLastLocalBackupResult,
  BackupFrequency,
  BackupOutcome,
} from '@/db/settings';
import { resyncAfterRestore } from '@/lib/restoreSync';
import { authenticate, withoutRelock } from '@/lib/appLock';
import { SkyHeader, HeaderSummary } from '@/features/home/SkyHeader';
import { ListCard } from '@/components/SummaryCard';
import { HomeWallpaper } from '@/features/home/HomeWallpaper';
import { BackupStatusCard } from '@/features/backup/BackupStatusCard';
import { BackupRow } from '@/features/backup/BackupRow';
import ReanimatedAnimated from 'react-native-reanimated';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { PrimaryButton } from '@/components/PrimaryButton';
import { theme } from '@/constants/theme';
import { errorMessage } from '@/lib/errorMessage';
import { homeInk } from '@/features/home/homeInk';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { listScreenStyles } from '@/features/shared/listScreenStyles';
import { showAlert } from '@/components/AppDialog';
import { styles } from '@/features/backup/backup.styles';
import { backupStatus, formatBytes, formatWhen } from '@/features/backup/backupStatus';
import { useAppLock } from '@/lib/AppLockContext';

/** How many backups the timeline shows before "See all". */
const COLLAPSED_FILES = 3;

export default function BackupScreen() {
  const { lockEnabled } = useAppLock();
  const insets = useSafeAreaInsets();
  // The header sits over the page and shrinks as it scrolls.
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('backup');
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const [localFolderUri, setLocalFolderUri] = useState<string | null>(null);
  const [lastLocalBackup, setLastLocalBackup] = useState<string | null>(null);
  const [localResult, setLocalResult] = useState<BackupOutcome | null>(null);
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
  // A restore waiting on the preview sheet, and whether it's running.
  const [pending, setPending] = useState<{
    snapshot: BackupSnapshot;
    preview: RestorePreview;
    folderUri?: string;
  } | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const loadData = useCallback(async () => {
    const [safety, folder, lastAt, result, freq] = await Promise.all([
      getSafetyCopyInfo().then(
        (info) => ({ info, unavailable: false }),
        () => ({ info: null, unavailable: true })
      ),
      getLocalBackupFolderUri(),
      getLastLocalBackupAt(),
      getLastLocalBackupResult(),
      getBackupFrequency(),
    ]);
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
    const latest = list?.find((file) => file.summary);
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

  const run = (label: string, fn: () => Promise<void>, opts?: { confirm?: boolean }) =>
    runAction(async () => {
      setBusy(label);
      try {
        await fn();
        // A brief "done" checkmark (PrimaryButton `done`), wired only to `backup-now-local` (see
        // `opts.confirm` below), not every button this helper runs.
        if (opts?.confirm) {
          setDoneLabel(label);
          await new Promise((resolve) => setTimeout(resolve, 380));
          setDoneLabel(null);
        }
      } catch (e) {
        showAlert('Something went wrong', errorMessage(e));
      } finally {
        setBusy(null);
        await load();
      }
    });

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
    });

  const restoreFromFile = () =>
    run('restore-file', async () => {
      // Accept any file type and validate the JSON afterward: many file managers report a .json file's MIME
      // type inconsistently, which would otherwise grey out the very file the user is picking.
      const result = await withoutRelock(() => DocumentPicker.getDocumentAsync({ type: '*/*' }));
      if (result.canceled || !result.assets?.[0]) return;
      const picked = new File(result.assets[0].uri);
      if (isTooLargeForBackup(result.assets[0].size ?? picked.size)) {
        throw new Error('That file is far too large to be a Yume backup — pick a full backup Yume exported.');
      }
      const content = await picked.text();
      let snapshot: BackupSnapshot;
      try {
        snapshot = JSON.parse(content);
      } catch {
        throw new Error('That file isn’t valid JSON — pick a full backup Yume exported.');
      }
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
      'This replaces what is in the app now with the saved recovery snapshot. Check its saved date before continuing: it may come from an earlier restore. What is there now is kept as a new recovery copy.',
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

  /** Everything after a restore succeeds: re-sync, then say so — offering Undo when a safety copy is in place. */
  const finishRestore = ({
    skippedColumns,
    emptiedTables = [],
    undoAvailable,
    folderSaved = true,
  }: RestoreResult & { undoAvailable: boolean; folderSaved?: boolean }) => {
    // Everything scheduled outside the DB still describes pre-restore data: loan due reminders, the
    // reminder schedule, and home-screen widgets. Best-effort; the restore already succeeded.
    void resyncAfterRestore();
    const note =
      skippedColumns.length > 0
        ? `\n\nHeads up: ${skippedColumns.length} field${
            skippedColumns.length === 1 ? '' : 's'
          } in this backup aren’t part of this version of Yume and were skipped (${skippedColumns.join(
            ', '
          )}). Everything else was restored.`
        : '';
    // An older backup has no section for something added since: what was here is gone, so say what.
    const emptiedNote =
      emptiedTables.length > 0
        ? `\n\nThis backup is from an older version and had nothing for: ${emptiedTables
            .map((t) => t.replace(/_/g, ' '))
            .join(', ')}. Those are now empty.`
        : '';
    const folderNote = folderSaved
      ? ''
      : '\n\nYour data is restored, but backup folder settings could not be saved. Choose the folder again in Backup.';
    showAlert(
      'Restore complete',
      undoAvailable
        ? `Your data has been restored.${note}${emptiedNote}${folderNote}\n\nNot what you expected? You can put back your data from before this restore.`
        : `Your data has been restored.${note}${emptiedNote}${folderNote}`,
      undoAvailable
        ? [
            { text: 'Undo restore', onPress: confirmUndo },
            { text: 'OK', onPress: goHome },
          ]
        : [{ text: 'OK', onPress: goHome }]
    );
  };

  /** Shows the restore preview for a backup; the sheet's Restore does the rest. */
  const confirmAndRestore = async (snapshot: BackupSnapshot, folderUri?: string) => {
    const backup = summarizeSnapshot(snapshot);
    if (!backup) throw new Error('That file isn’t a Yume backup — pick a full backup Yume exported.');
    // A backup without a usable export time still restores; the preview just doesn't say when it was made.
    const exportedAt = Number.isNaN(Date.parse(snapshot.exportedAt)) ? null : snapshot.exportedAt;
    const [current, lostCount] = await Promise.all([
      getCurrentSummary(),
      exportedAt ? countEntriesSavedAfter(exportedAt) : Promise.resolve(0),
    ]);
    setPending({
      snapshot,
      folderUri,
      preview: { exportedAt: exportedAt ?? '', backup, current, lostCount },
    });
  };

  const restorePending = () =>
    runAction(async () => {
      if (!pending) return;
      const { snapshot, folderUri } = pending;
      if (folderUri && !(await unlockedForExport())) return;
      const adoptFolder = async () => {
        if (!folderUri) return true;
        try {
          await setLastLocalBackupAt(snapshot.exportedAt);
          await setLastLocalBackupResult({ at: new Date().toISOString(), ok: true });
          await setLocalBackupFolderUri(folderUri);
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
        finishRestore({ ...result, folderSaved });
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
                  try {
                    const result = await restoreKeepingSafetyCopy(snapshot, { withoutCopy: true });
                    const folderSaved = await adoptFolder();
                    finishRestore({ ...result, folderSaved });
                  } catch (err) {
                    showAlert('Something went wrong', errorMessage(err));
                  }
                }),
            },
          ]
        );
      } finally {
        setRestoring(false);
      }
    });

  const choosePickFolder = () =>
    run('pick-folder', async () => {
      const uri = await pickBackupFolder();
      if (!uri) return;
      const existing = await listLocalBackups(uri);
      const latest = existing.find((file) => file.summary);
      const startFolderBackups = async () => {
        if (!(await unlockedForExport())) return;
        await queueLocalBackup(async () => {
          const { sizeBytes } = await writeLocalBackupNow(uri, { preserveExisting: true });
          await setLastLocalBackupResult({ at: new Date().toISOString(), ok: true, sizeBytes });
          await setLocalBackupFolderUri(uri);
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

  const backupNowLocal = () =>
    run(
      'backup-now-local',
      () =>
        queueLocalBackup(async () => {
          if (!localFolderUri) return;
          try {
            const scannedFiles = await listLocalBackups(localFolderUri, Infinity);
            const latest = scannedFiles.find((file) => file.summary);
            const { sizeBytes } = await writeLocalBackupNow(localFolderUri, {
              preserveExisting: localBackupNeedsReview(latest, await getLastLocalBackupAt()),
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
  const shownFiles = files ? (showAll ? files : files.slice(0, COLLAPSED_FILES)) : [];
  const hasFolder = !!localFolderUri;

  if (!hasData && loadError)
    return <ScreenLoadError title="Backup" message={loadError} onRetry={() => void load()} />;

  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <ReanimatedAnimated.ScrollView
        ref={scrollRef}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingTop: headerHeight,
          paddingBottom: theme.layout.screenScrollPad + insets.bottom,
        }}
      >
        {loadError && (
          <Appear style={listScreenStyles.errorBanner}>
            <Text style={listScreenStyles.errorTitle}>Couldn’t load your backup settings</Text>
            <Text style={listScreenStyles.errorDetail}>{loadError}</Text>
            <PrimaryButton title="Retry" compact variant="secondary" onPress={() => void load()} />
          </Appear>
        )}
        <LoadFade loaded={loaded}>
          {!loaded ? (
            <View style={styles.statusSkeleton}>
              <Skeleton width={200} height={16} radius={4} />
              <Skeleton width={240} height={12} radius={4} style={{ marginTop: 8 }} />
              <Skeleton width={240} height={44} radius={999} style={{ marginTop: 14 }} />
            </View>
          ) : (
            <BackupStatusCard
              status={status}
              hasFolder={hasFolder}
              actionTitle={
                !hasFolder
                  ? busy === 'pick-folder'
                    ? 'Choosing…'
                    : 'Choose folder'
                  : folderError
                    ? busy === 'pick-folder'
                      ? 'Choosing…'
                      : 'Choose another folder'
                    : busy === 'backup-now-local'
                      ? 'Backing up…'
                      : 'Back up now'
              }
              done={doneLabel === 'backup-now-local'}
              busy={!!busy}
              onAction={!hasFolder || folderError ? choosePickFolder : backupNowLocal}
              frequency={frequency}
              onChangeFrequency={onChangeFrequency}
              onForget={forgetFolder}
            />
          )}
        </LoadFade>

        <View style={styles.fileTiles}>
          <FileTile
            icon="download"
            label="Save backup file"
            sub={busy === 'export-json' ? 'Saving…' : 'To restore or move phones'}
            onPress={busy ? undefined : exportJsonLocally}
            dimmed={!!busy && busy !== 'export-json'}
          />
          <FileTile
            icon="upload"
            label="Restore from file"
            sub={busy === 'restore-file' ? 'Opening…' : 'Pick a Yume backup'}
            onPress={busy ? undefined : restoreFromFile}
            dimmed={!!busy && busy !== 'restore-file'}
          />
        </View>

        {(hasFolder || safetyInfo || safetyUnavailable) && (
          <View style={styles.titleRow}>
            <Text style={styles.sectionTitle}>Saved backups</Text>
            {files && files.length > COLLAPSED_FILES && (
              <ScaleButton
                onPress={() => setShowAll((v) => !v)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityState={{ expanded: showAll }}
                accessibilityLabel={showAll ? 'Show fewer backups' : `Show all ${files.length} backups`}
                style={styles.linkAction}
              >
                <Text style={styles.seeAll}>{showAll ? 'Show less' : `See all ${files.length} →`}</Text>
              </ScaleButton>
            )}
          </View>
        )}
        {(safetyInfo || safetyUnavailable || shownFiles.length > 0) && (
          <ListCard style={styles.timeline}>
            {safetyInfo && (
              <BackupRow
                recovery
                title="Saved recovery snapshot"
                sub={`${formatWhen(safetyInfo.savedAt)} · ${safetyInfo.transactions} ${
                  safetyInfo.transactions === 1 ? 'entry' : 'entries'
                }, ${safetyInfo.accounts} ${safetyInfo.accounts === 1 ? 'account' : 'accounts'}`}
                note="Kept before a restore · separate from folder backups"
                action="Put back"
                actionLabel="Putting back…"
                busy={busy === 'undo-restore'}
                accessibilityLabel="Put back the saved recovery snapshot"
                onPress={confirmUndo}
                disabled={!!busy}
              />
            )}
            {safetyUnavailable && (
              <BackupRow
                recovery
                title="Recovery snapshot unavailable"
                sub="Couldn’t read the recovery snapshot. Try opening Backup & restore again."
                action=""
                accessibilityLabel="Recovery snapshot unavailable"
              />
            )}
            {shownFiles.map((file, i) => (
              <BackupRow
                key={file.uri}
                divider={i > 0 || !!safetyInfo || safetyUnavailable}
                latest={i === 0 && !!file.summary}
                title={file.exportedAt ? formatWhen(file.exportedAt) : 'Backup file'}
                sub={
                  file.summary
                    ? `${file.summary.entries} ${file.summary.entries === 1 ? 'entry' : 'entries'} · ${formatBytes(file.sizeBytes)}`
                    : 'Couldn’t read this file'
                }
                action="Restore"
                accessibilityLabel={`Restore the backup from ${
                  file.exportedAt ? formatWhen(file.exportedAt) : 'this file'
                }`}
                onPress={() => restoreFile(file)}
                disabled={!!busy || !file.summary}
              />
            ))}
          </ListCard>
        )}
        {loaded && hasFolder && !folderError && shownFiles.length === 0 && (
          <ListCard style={[styles.emptyCard, (safetyInfo || safetyUnavailable) && styles.emptyAfter]}>
            <Text style={styles.emptyTitle}>No backups yet</Text>
            <Text style={styles.emptySub}>
              Nothing in this folder yet. Tap Back up now to write the first one.
            </Text>
          </ListCard>
        )}
      </ReanimatedAnimated.ScrollView>
      <SkyHeader
        collapse={collapse}
        summary={<HeaderSummary rest={status.title} dot={status.tint} />}
        title="Backup & restore"
        showBack
        hideUser
        wallpaper
      />
      <RestorePreviewSheet
        preview={pending?.preview ?? null}
        busy={restoring}
        onCancel={() => setPending(null)}
        onRestore={() => void restorePending()}
      />
    </View>
  );
}

/** One of the two file actions, side by side under the status card. */
function FileTile({
  icon,
  label,
  sub,
  onPress,
  dimmed,
}: {
  icon: 'download' | 'upload';
  label: string;
  sub: string;
  onPress?: () => void;
  dimmed?: boolean;
}) {
  const stacked = useStacked();
  return (
    <ScaleButton
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={sub}
      accessibilityState={{ disabled: !onPress }}
      style={[styles.fileTile, stacked && styles.fullWidth, dimmed && styles.tileDimmed]}
    >
      <View style={styles.fileIcon}>
        <Feather name={icon} size={17} color={homeInk.link} />
      </View>
      <Text style={styles.fileLabel}>{label}</Text>
      <Text style={styles.fileSub}>{sub}</Text>
    </ScaleButton>
  );
}
