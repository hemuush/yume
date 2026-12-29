/** What a restore could not bring over because this version has no place for it, or '' when everything came. */
export function skippedNote(columns: string[]): string {
  if (columns.length === 0) return '';
  const one = columns.length === 1;
  return `${columns.length} ${
    one ? 'field in this backup isn’t' : 'fields in this backup aren’t'
  } part of this version of Yume and ${one ? 'was' : 'were'} skipped (${columns.join(
    ', '
  )}). Everything else was restored.`;
}

/** Said after a restore on a phone with no backup folder: the source phone's folder and schedule don't come along. */
export const NO_FOLDER_AFTER_RESTORE =
  'This phone has no backup folder yet, so new entries aren’t backed up. Choose one to turn automatic backup on.';
