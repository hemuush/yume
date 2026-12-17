import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { runOnJS, useAnimatedReaction } from 'react-native-reanimated';
import {
  useReanimatedKeyboardAnimation,
  KeyboardEvents,
  useKeyboardState,
} from 'react-native-keyboard-controller';

// Keep following the closing animation until didHide or a missing-event timeout.
const KEYBOARD_CLOSE_MS = 600;
export function useKeyboardOpen(): boolean {
  const { height } = useReanimatedKeyboardAnimation();
  const reported = useKeyboardState((state) => state.isVisible);
  const [open, setOpen] = useState(reported);
  const wasVisible = useRef(reported);
  const closing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Native visibility itself depends on didHide. A zero-height transition
  // independently recovers a lost event. Ignore transient zeroes on reopen.
  const reconcile = useCallback(
    (zero: boolean) => {
      clearTimeout(closing.current);
      if (zero)
        closing.current = setTimeout(() => {
          if (height.get() === 0) setOpen(false);
        }, KEYBOARD_CLOSE_MS);
    },
    [height]
  );
  useAnimatedReaction(
    () => height.get() === 0,
    (zero, previous) => {
      if (previous !== null && zero !== previous) runOnJS(reconcile)(zero);
    }
  );
  useEffect(() => {
    // A mounted, closed sheet needs no timeout. Only fall back after a real
    // close, and cancel that fallback if another field reopens the keyboard.
    if (reported) setOpen(true);
    // Visibility and height can each be stale independently. A reported close
    // must recover even when Android never supplies the final zero-height frame.
    else if (wasVisible.current) closing.current = setTimeout(() => setOpen(false), KEYBOARD_CLOSE_MS);
    wasVisible.current = reported;
    return () => clearTimeout(closing.current);
  }, [reported]);
  useEffect(() => {
    const on = () => {
      clearTimeout(closing.current);
      setOpen(true);
    };
    const off = () => {
      clearTimeout(closing.current);
      setOpen(false);
    };
    // `?.`: a test double of the library has no event emitter.
    const subs = [
      Keyboard.addListener('keyboardDidShow', on),
      Keyboard.addListener('keyboardDidHide', off),
      KeyboardEvents?.addListener('keyboardDidShow', on),
      KeyboardEvents?.addListener('keyboardDidHide', off),
    ];
    return () => subs.forEach((sub) => sub?.remove());
  }, []);
  return open;
}
