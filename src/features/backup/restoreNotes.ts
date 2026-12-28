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
