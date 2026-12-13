import { useEffect, useRef } from 'react';
import { Keyboard } from 'react-native';

/**
 * Runs `onHide` when the keyboard closes, after blurring the focused field: on Android the back gesture or
 * "down" key hides it but leaves focus, so `onBlur` never fires and Add's number pad stayed hidden.
 */
export function useOnKeyboardHide(active: boolean, onHide: () => void): void {
  const latest = useRef(onHide);
  useEffect(() => {
    latest.current = onHide;
  });
  useEffect(() => {
    // A mounted screen must not blur a different sheet's newly focused amount.
    if (!active) return;
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      // Blurs whichever text field still has focus (the keyboard is already down).
      Keyboard.dismiss();
      latest.current();
    });
    return () => sub.remove();
  }, [active]);
}
