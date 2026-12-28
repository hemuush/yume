import { runInThisContext } from 'node:vm';

/**
 * Switches the time zone dates are read in, and returns how to put it back. Jest hands a suite a copy of
 * `process.env`, so setting `process.env.TZ` there changes nothing: the real process has to be told.
 */
export function setTimeZone(zone: string): () => void {
  const env = (runInThisContext('process') as NodeJS.Process).env;
  const before = env.TZ;
  env.TZ = zone;
  return () => {
    // Deleting TZ would leave Node on the last zone, so fall back to the one the machine reports.
    env.TZ = before ?? hostZone;
  };
}

const hostZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
