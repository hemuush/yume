import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, PanResponder, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import ReanimatedAnimated, { FadeInDown, FadeOutDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { haptics } from '@/lib/haptics';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { useStableCallback } from '@/hooks/useStableCallback';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { MOTION } from '@/lib/animation';
import { useSchemeVersion } from '@/theme/SchemeBoundary';
import { showAlert } from '@/components/AppDialog';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { errorMessage } from '@/lib/errorMessage';
import { themedStyles } from '@/theme/themedStyles';
import { isDialogOpen } from './dialogOpen';
import { UndoToastHostContext } from './undoToastHost';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface ToastState {
  key: number;
  message: string;
  onUndo: () => void | Promise<unknown>;
}

const UndoToastContext = createContext<{
  show: (message: string, onUndo: () => void | Promise<unknown>) => void;
  /** Raises the toast by this much; 0 puts it back. */
  setLift: (lift: number) => void;
} | null>(null);

// Long enough to read and react to, short enough not to overstay (about the Gmail/Apple Mail
// undo-send window). The phone's own accessibility setting can only make it longer.
const AUTO_DISMISS_MS = 4000;
/** How often a toast under a dialog looks whether the dialog has been answered. */
const COVERED_CHECK_MS = 500;
/** How far down the toast must be dragged before letting go sends it away. */
const SWIPE_AWAY_PX = 24;

/**
 * Mounted once at the root so any screen can call `useUndoToast().show(...)` after a delete. One toast at a
 * time: a delete landing while one shows is queued and gets its own full `AUTO_DISMISS_MS` (no undo dropped).
 * It is drawn over the screen, or inside the front sheet that has a place for it (UndoToastSlot).
 */
export function UndoToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [queuedCount, setQueuedCount] = useState(0);
  // Room for a button the screen in front keeps in the bottom corner.
  const [lift, setLift] = useState(0);
  const queue = useRef<ToastState[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keyRef = useRef(0);
  const activeToast = useRef<ToastState | null>(null);

  // A ref, not a direct recursive reference — `showNext` scheduling its own
  // next call by name would read the binding before it's fully initialized.
  const showNextRef = useRef<() => void>(() => {});
  const showNext = useCallback(() => {
    timer.current = null;
    const next = queue.current.shift() ?? null;
    activeToast.current = next;
    setToast(next);
    setQueuedCount(queue.current.length);
    if (!next) return;
    // A dialog asked by the same action ("Change future ones too?") covers the toast: its time starts again once that is
    // answered, or Undo would be gone before it could be seen.
    const leaveAfter = (ms: number) => {
      const wait = (covered: boolean) => {
        timer.current = setTimeout(
          () => {
            if (isDialogOpen()) wait(true);
            else if (covered) wait(false);
            else showNextRef.current();
          },
          covered ? COVERED_CHECK_MS : ms
        );
      };
      wait(false);
    };
    leaveAfter(AUTO_DISMISS_MS);
    // Android's "Time to take action" setting: someone who needs longer to reach Undo gets it.
    void AccessibilityInfo.getRecommendedTimeoutMillis(AUTO_DISMISS_MS).then(
      (ms) => {
        if (ms <= AUTO_DISMISS_MS || activeToast.current !== next || !timer.current) return;
        clearTimeout(timer.current);
        leaveAfter(ms);
      },
      () => {}
    );
  }, []);
  // Refs are only safe to write outside render; `showNext` is stable (closes over refs and setState only),
  // so this keeps the write out of the render body.
  useEffect(() => {
    showNextRef.current = showNext;
    return () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      activeToast.current = null;
      queue.current = [];
    };
  }, [showNext]);

  const show = useCallback(
    (message: string, onUndo: () => void | Promise<unknown>) => {
      keyRef.current += 1;
      queue.current.push({ key: keyRef.current, message, onUndo });
      if (!timer.current) {
        showNext();
      } else {
        setQueuedCount(queue.current.length);
      }
    },
    [showNext]
  );

  const undo = useCallback(
    (key: number) => {
      const current = activeToast.current;
      if (!current || current.key !== key) return;
      // Consume before user code: repeated taps and exiting views cannot undo or dismiss the next toast.
      activeToast.current = null;
      if (timer.current) clearTimeout(timer.current);
      showNext();
      haptics.tap();
      const fail = (e: unknown) => showAlert('Couldn’t undo', errorMessage(e));
      try {
        // The toast outlives the screen that showed it: whatever is open now has to hear that the data went back.
        void Promise.resolve(current.onUndo()).then(emitTransactionsChanged).catch(fail);
      } catch (e) {
        fail(e);
      }
    },
    [showNext]
  );

  /** Swiped away: the toast leaves early and the next queued one gets its turn. */
  const dismiss = useCallback(
    (key: number) => {
      if (activeToast.current?.key !== key) return;
      if (timer.current) clearTimeout(timer.current);
      showNext();
    },
    [showNext]
  );

  const value = useMemo(() => ({ show, setLift }), [show]);

  // A toast is silent to TalkBack otherwise (it never takes focus); MilestoneNote announces the same way. Here and not in
  // the view, which is drawn afresh when a sheet opens or closes under it: this speaks once per toast.
  const message = toast?.message;
  const toastKey = toast?.key;
  useEffect(() => {
    if (message) void AccessibilityInfo.announceForAccessibility(`${message}. Undo available.`);
  }, [message, toastKey]);

  // The sheets open now that can draw the toast, the front one last.
  const [slots, setSlots] = useState<string[]>([]);
  const register = useCallback((id: string) => {
    setSlots((open) => [...open, id]);
    return () => setSlots((open) => open.filter((other) => other !== id));
  }, []);
  const front = slots.at(-1) ?? null;
  const host = useMemo(
    () => ({
      register,
      front,
      toast: toast && (
        <ToastView
          key={toast.key}
          toast={toast}
          onUndo={undo}
          onDismiss={dismiss}
          queued={queuedCount}
          // A sheet has no such button of the screen's under the toast.
          lift={front ? 0 : lift}
        />
      ),
    }),
    [register, front, toast, undo, dismiss, queuedCount, lift]
  );

  return (
    <UndoToastContext.Provider value={value}>
      <UndoToastHostContext.Provider value={host}>{children}</UndoToastHostContext.Provider>
      {!front && host.toast}
    </UndoToastContext.Provider>
  );
}

function ToastView({
  toast,
  onUndo,
  onDismiss,
  queued,
  lift,
}: {
  toast: ToastState;
  onUndo: (key: number) => void;
  onDismiss: (key: number) => void;
  queued: number;
  lift: number;
}) {
  useSchemeVersion();
  const insets = useSafeAreaInsets();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.94);
  // A downward swipe sends the toast away when it is in the way of what is behind it.
  const reduce = useReduceMotion();
  const [dragY] = useState(() => new Animated.Value(0));
  const move = useStableCallback((dy: number) => {
    if (!reduce) dragY.setValue(Math.max(0, dy));
  });
  const release = useStableCallback((dy: number) => {
    if (dy > SWIPE_AWAY_PX) {
      haptics.tap();
      onDismiss(toast.key);
    } else if (!reduce) {
      Animated.timing(dragY, {
        toValue: 0,
        duration: DURATIONS.standard,
        easing: EASE_OUT,
        useNativeDriver: true,
      }).start();
    }
  });
  const pan = useMemo(
    () =>
      PanResponder.create({
        // Down and mostly vertical; a tap stays with Undo.
        onMoveShouldSetPanResponder: (_, g) => g.dy > 10 && g.dy > Math.abs(g.dx),
        onPanResponderMove: (_, g) => move(g.dy),
        onPanResponderRelease: (_, g) => release(g.dy),
        onPanResponderTerminate: () => release(0),
      }),
    [move, release]
  );

  return (
    <ReanimatedAnimated.View
      entering={FadeInDown.duration(DURATIONS.slideIn)
        .easing(MOTION.ease)
        .withInitialValues({ opacity: 0, transform: [{ translateY: 16 }] })
        .reduceMotion(ReduceMotion.System)}
      exiting={FadeOutDown.duration(DURATIONS.rowExit).easing(MOTION.exit).reduceMotion(ReduceMotion.System)}
      // Fades as one layer: Android otherwise fades the pill's parts one by one.
      needsOffscreenAlphaCompositing
      // Just clear of the phone's own bar.
      style={[styles.wrap, { bottom: insets.bottom + 12 + lift }]}
      pointerEvents="box-none"
    >
      <Animated.View
        testID="undo-pill"
        style={[styles.pill, { transform: [{ translateY: dragY }] }]}
        {...pan.panHandlers}
      >
        <Text style={styles.message}>
          {toast.message}
          {/* Another delete landed while this toast was still showing — say so,
              so the still-queued undo doesn’t feel like it vanished. */}
          {queued > 0 ? ` · +${queued} more` : ''}
        </Text>
        <AnimatedPressable
          onPress={() => onUndo(toast.key)}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          // The word is ~18dp tall; the slop reaches toward 48dp (the pill caps it).
          hitSlop={{ top: 15, bottom: 15, left: 8, right: 8 }}
          style={[styles.undoWord, animatedStyle]}
          accessibilityRole="button"
          accessibilityLabel="Undo"
        >
          <Text style={styles.undo}>Undo</Text>
        </AnimatedPressable>
      </Animated.View>
    </ReanimatedAnimated.View>
  );
}

export function useUndoToast() {
  const ctx = useContext(UndoToastContext);
  if (!ctx) throw new Error('useUndoToast must be used within UndoToastProvider');
  return ctx;
}

/**
 * Keeps the Undo toast clear of a button a screen holds in the bottom corner: pass its room while the screen is in
 * front, and 0 otherwise. A tap meant for the button must never land on Undo.
 */
export function useUndoToastLift(lift: number) {
  const { setLift } = useUndoToast();
  useEffect(() => {
    if (!lift) return;
    setLift(lift);
    return () => setLift(0);
  }, [lift, setLift]);
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: {
      position: 'absolute',
      left: 0,
      right: 0,
      paddingHorizontal: theme.space.xxl,
      alignItems: 'center',
    },
    // A flat ink pill above the tab bar, Undo as a bold word at its end.
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 50,
      // Half the one-line height, not a full pill: with a taller message the corners would cut into its first word.
      borderRadius: 25,
      paddingVertical: 8,
      paddingLeft: 18,
      paddingRight: 8,
      backgroundColor: theme.colors.ink,
      maxWidth: 420,
      width: '100%',
    },
    message: {
      flex: 1,
      minWidth: 0,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.background,
    },
    undoWord: {
      minHeight: 44,
      justifyContent: 'center',
      borderRadius: theme.radius.pill,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    undo: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.background },
  })
);
