/** A copy kept outside the phone this recently still covers the data well enough to call it safe. */
const OFF_PHONE_COPY_DAYS = 30;
const DAY_MS = 86400000;

export function hasRecentOffPhoneCopy(at: string | null | undefined, now: Date = new Date()): boolean {
  if (!at) return false;
  const age = now.getTime() - Date.parse(at);
  // A copy dated ahead was made while the phone's clock was wrong: its age is unknown, so it is not relied on.
  return age >= -DAY_MS && age <= OFF_PHONE_COPY_DAYS * DAY_MS;
}
