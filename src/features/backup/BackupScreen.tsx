import { ScaleButton } from '@/components/ScaleButton';
import { Appear } from '@/components/Appear';
import { Collapsible } from '@/components/Collapsible';
import { LoadFade } from '@/components/LoadFade';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RestorePreviewSheet } from './RestorePreviewSheet';
import { LocalBackupFile } from '@/lib/localBackup';
import { SkyHeader, HeaderSummary } from '@/components/SkyHeader';
import { ListCard } from '@/components/SummaryCard';
import { HomeWallpaper } from '@/components/HomeWallpaper';
import { AutomaticBackupCard, BackupStatusCard } from './BackupStatusCard';
import { BackupRow } from './BackupRow';
import { FileRow } from './FileRow';
import { useBackup } from './useBackup';
import ReanimatedAnimated from 'react-native-reanimated';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { PrimaryButton } from '@/components/PrimaryButton';
import { theme } from '@/constants/theme';
import { styles } from './backup.styles';
import { formatBytes, formatWhen } from './backupStatus';
import { BackupSkeleton } from '@/components/PageSkeletons';

/** How many backups the timeline shows before "See all". */
const COLLAPSED_FILES = 3;

/** The status, the automatic schedule, the restore points and the two file actions; useBackup does the work. */
export default function BackupScreen() {
  const insets = useSafeAreaInsets();
  // The header sits over the page and shrinks as it scrolls.
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('backup');
  const [showAll, setShowAll] = useState(false);
  const [warm, setWarm] = useState(false);
  const {
    status,
    files,
    hasFolder,
    folderError,
    frequency,
    busy,
    doneLabel,
    safetyInfo,
    safetyUnavailable,
    pending,
    cancelPending,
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
  } = useBackup();
  const latestFile = files.find((file) => file.summary);
  const shownFiles = showAll ? files.length : Math.min(files.length, COLLAPSED_FILES);
  const fileRow = (file: LocalBackupFile, i: number) => (
    <BackupRow
      key={file.uri}
      divider={i === 0 && (!!safetyInfo || safetyUnavailable)}
      timeline={{ first: i === 0, last: i === shownFiles - 1 }}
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
  );

  if (!hasData && loadError)
    return <ScreenLoadError title="Backup & restore" message={loadError} onRetry={() => void load()} />;

  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <SkyHeader
        collapse={collapse}
        listInset={headerHeight}
        summary={<HeaderSummary rest={status.title} dot={status.tint} />}
        title="Backup & restore"
        showBack
        wallpaper
      />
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
          <Appear style={styles.errorBanner}>
            <Text style={styles.errorTitle}>Couldn’t load your backup settings</Text>
            <Text style={styles.errorDetail}>{loadError}</Text>
            <PrimaryButton title="Retry" compact variant="secondary" onPress={() => void load()} />
          </Appear>
        )}
        <LoadFade loaded={loaded}>
          {!loaded ? (
            <BackupSkeleton />
          ) : (
            <BackupStatusCard
              status={status}
              latest={
                latestFile?.summary
                  ? { entries: latestFile.summary.entries, size: formatBytes(latestFile.sizeBytes) }
                  : null
              }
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
            />
          )}
          {loaded && (
            <>
              <Text style={styles.sectionTitle} accessibilityRole="header">
                Automatic backup
              </Text>
              <AutomaticBackupCard
                hasFolder={hasFolder}
                busy={!!busy}
                frequency={frequency}
                onChangeFrequency={onChangeFrequency}
                onForget={forgetFolder}
              />
            </>
          )}
        </LoadFade>

        {(safetyInfo || safetyUnavailable || files.length > 0) && (
          <View style={styles.titleRow}>
            <Text style={styles.sectionTitle} accessibilityRole="header">
              Restore points
            </Text>
            {files.length > COLLAPSED_FILES && (
              <ScaleButton
                onPressIn={() => setWarm(true)}
                onPress={() => setShowAll((v) => !v)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityState={{ expanded: showAll }}
                accessibilityLabel={showAll ? 'Show less, backups' : `See all ${files.length} backups`}
                style={styles.linkAction}
              >
                <Text style={styles.seeAll}>{showAll ? 'Show less' : `See all ${files.length}`}</Text>
              </ScaleButton>
            )}
          </View>
        )}
        {(safetyInfo || safetyUnavailable || files.length > 0) && (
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
            {files.slice(0, COLLAPSED_FILES).map(fileRow)}
            <Collapsible
              open={showAll}
              warm={warm}
              estimate={Math.max(0, files.length - COLLAPSED_FILES) * 64}
            >
              {() => files.slice(COLLAPSED_FILES).map((file, i) => fileRow(file, i + COLLAPSED_FILES))}
            </Collapsible>
          </ListCard>
        )}
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Move or keep a copy
        </Text>
        <ListCard>
          <FileRow
            icon="download"
            label="Save backup file"
            sub={busy === 'export-json' ? 'Saving…' : 'To restore or move phones'}
            onPress={busy ? undefined : exportJsonLocally}
            dimmed={!!busy && busy !== 'export-json'}
          />
          <FileRow
            icon="upload"
            divider
            label="Restore from file"
            sub={busy === 'restore-file' ? 'Opening…' : 'Pick a Yume backup'}
            onPress={busy ? undefined : restoreFromFile}
            dimmed={!!busy && busy !== 'restore-file'}
          />
        </ListCard>
      </ReanimatedAnimated.ScrollView>
      <RestorePreviewSheet
        preview={pending?.preview ?? null}
        busy={restoring}
        onCancel={cancelPending}
        onRestore={() => void restorePending()}
      />
    </View>
  );
}
