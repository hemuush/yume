/** A copy kept outside the phone this recently still covers the data well enough to call it safe. */
const OFF_PHONE_COPY_DAYS = 30;

export function hasRecentOffPhoneCopy(at: string | null | undefined, now: Date = new Date()): boolean {
  return !!at && now.getTime() - Date.parse(at) <= OFF_PHONE_COPY_DAYS * 86400000;
}
