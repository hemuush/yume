import { File } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import { withoutRelock } from './appLock';
import {
  type BackupSnapshot,
  summarizeSnapshot,
  getCurrentSummary,
  countMissingEntries,
  isTooLargeForBackup,
} from './backup';

/**
 * The picker reads a chosen file through its own copy in the app's cache: the whole ledger in plain text, which
 * nothing else would delete. Only that copy is removed, never the file the person picked.
 */
function removePickerCopy(file: File): void {
  try {
    if (/^file:.*\/cache\/DocumentPicker\//.test(file.uri)) file.delete();
  } catch {
    // best effort: a leftover cache file is cleared by Android
  }
}

export async function pickSnapshot() {
  // Accept any file type and validate the JSON afterward: many file managers report a .json file's MIME
  // type inconsistently, which would otherwise grey out the very file the user is picking.
  const result = await withoutRelock(() => DocumentPicker.getDocumentAsync({ type: '*/*' }));
  if (result.canceled || !result.assets?.[0]) return;
  const picked = new File(result.assets[0].uri);
  let content: string;
  try {
    if (isTooLargeForBackup(result.assets[0].size ?? picked.size)) {
      throw new Error('That file is far too large to be a Yume backup. Pick a full backup Yume exported.');
    }
    content = await picked.text();
  } finally {
    removePickerCopy(picked);
  }
  let snapshot: BackupSnapshot;
  try {
    snapshot = JSON.parse(content);
  } catch {
    throw new Error('That file isn’t valid JSON. Pick a full backup Yume exported.');
  }

  return snapshot;
}

export async function previewSnapshot(snapshot: BackupSnapshot) {
  const backup = summarizeSnapshot(snapshot);
  if (!backup) throw new Error('That file isn’t a Yume backup. Pick a full backup Yume exported.');
  const exportedAt =
    typeof snapshot.exportedAt === 'string' && Number.isFinite(Date.parse(snapshot.exportedAt))
      ? snapshot.exportedAt
      : '';
  const current = await getCurrentSummary();
  const lostCount = current.entries ? await countMissingEntries(snapshot) : 0;
  return { backup, current, exportedAt, lostCount };
}
