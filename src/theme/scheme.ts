/**
 * Which of the two modes the app is drawn in, as plain module state (no React), so a style sheet or a colour
 * helper can ask "light or dark?" without a hook. `applyScheme` is the one writer; the `AppearanceProvider` calls
 * it from what the person chose and the phone's own setting.
 */

export type Scheme = 'light' | 'dark';
/** What the person picked: follow the phone, or fix one mode. */
export type AppearancePreference = 'system' | 'light' | 'dark';

let current: Scheme = 'light';
/** Bumped on every change, so a cached style sheet knows it was made for another mode. */
let version = 0;
/** When the mode last changed (0 = never), so a screen drawn again can tell it was drawn again for that. */
let changedAt = 0;
const listeners = new Set<() => void>();

export function getScheme(): Scheme {
  return current;
}

/** Whether the mode changed in the last moments, i.e. the screen being made is being drawn again for it. */
export function schemeChangedJustNow(withinMs = 2000): boolean {
  return changedAt > 0 && Date.now() - changedAt < withinMs;
}

export function getSchemeVersion(): number {
  return version;
}

/** How many forms are open that a redraw would empty, and the mode waiting for them to close. */
let held = 0;
let waiting: Scheme | null = null;

/**
 * A change of mode draws every screen again from scratch, which would close an open sheet and lose what was typed
 * in it. Whatever holds typed text calls this while it is open; the change waits until the last one is released.
 */
export function holdScheme(): () => void {
  held += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    held -= 1;
    // Next tick: one sheet often closes in the same moment the next one opens.
    if (held === 0 && waiting) setTimeout(applyWaiting, 0);
  };
}

function applyWaiting(): void {
  if (held > 0 || !waiting) return;
  const next = waiting;
  waiting = null;
  applyScheme(next);
}

/** Returns whether the mode changed now; while held, the change is kept for later. */
export function applyScheme(next: Scheme): boolean {
  if (held > 0) {
    waiting = next === current ? null : next;
    return false;
  }
  waiting = null;
  if (next === current) return false;
  current = next;
  version += 1;
  changedAt = Date.now();
  listeners.forEach((listener) => listener());
  return true;
}

export function subscribeScheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isAppearancePreference(value: unknown): value is AppearancePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

/** The mode a preference means right now, given what the phone says. */
export function resolveScheme(preference: AppearancePreference, system: Scheme | null | undefined): Scheme {
  if (preference === 'light' || preference === 'dark') return preference;
  return system === 'dark' ? 'dark' : 'light';
}
