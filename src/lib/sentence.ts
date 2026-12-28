/** A message as a full sentence: for a dialog, and before another sentence follows it. */
export function asSentence(text: string): string {
  const trimmed = text.trimEnd();
  return !trimmed || /[.!?…:]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

/** A form's one-line hint: a single sentence drops its full stop, so every form's hints end alike. */
export function asHint(text: string): string {
  return /^[^.!?]+\.$/.test(text) ? text.slice(0, -1) : text;
}
