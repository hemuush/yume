import { useState } from 'react';

/**
 * Which field a form's error is about, so it is said there and not beside Save. `fail` sets both; an error set any other
 * way (a failed write) is `rest`, shown beside the button. A mark lasts only while its message is still the error.
 */
export function useFieldError<Field extends string>(
  error: string | null | undefined,
  setError: (message: string) => void
) {
  const [mark, setMark] = useState<{ field: Field; message: string } | null>(null);
  const live = mark && mark.message === error ? mark : null;
  return {
    /** Returns the error too, for a write that has to throw it. */
    fail: (field: Field, message: string) => {
      setMark({ field, message });
      setError(message);
      return new Error(message);
    },
    at: (field: Field) => (live?.field === field ? live.message : null),
    rest: live ? null : (error ?? null),
  };
}
