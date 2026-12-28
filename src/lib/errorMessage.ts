/**
 * Text for anything thrown: its `message` if it has one, else the value as text; avoids typing errors as `any`.
 * An empty message counts as none: screens show an error only when there is text, so "" would hide the failure.
 */
export function errorMessage(e: unknown): string {
  return String((e as { message?: unknown } | null | undefined)?.message || e);
}
