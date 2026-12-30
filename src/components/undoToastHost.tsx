import { createContext, useContext, useEffect, useId, type ReactNode } from 'react';

/**
 * Where the Undo toast is drawn. A sheet that stays open after an action has its own window over the app, which would
 * cover a toast drawn at the root, so the front one of these takes it (UndoToast.tsx). Apart from UndoToast so that sheets,
 * which its error dialog is made of, can use it.
 */
export const UndoToastHostContext = createContext<{
  /** Offers a place for the toast; returns the way to withdraw it. */
  register: (id: string) => () => void;
  front: string | null;
  toast: ReactNode;
} | null>(null);

/** Put last inside a sheet's window. Draws nothing while there is no toast, or a window opened later has it. */
export function UndoToastSlot() {
  const host = useContext(UndoToastHostContext);
  const id = useId();
  const register = host?.register;
  useEffect(() => register?.(id), [register, id]);
  return host?.front === id ? host.toast : null;
}
