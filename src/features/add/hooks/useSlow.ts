import { useEffect, useState } from 'react';

/** A wait shorter than this is over before a notice about it could be read. */
const SLOW_MS = 180;

/** Whether `waiting` has gone on long enough to say so: a quick read never flashes a loading notice. */
export function useSlow(waiting: boolean): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
  return waiting && slow;
}
