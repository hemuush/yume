import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Pressable, StyleSheet, View } from 'react-native';
import ReanimatedAnimated, { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { SuuIllustration } from '@/components/SuuIllustration';
import { theme } from '@/constants/theme';
import { listBudgetsForMonth, periodMonthOf } from '@/db/budgets';
import { getMilestonesSeen, markMilestonesSeen } from '@/db/settings';
import { haptics } from '@/lib/haptics';
import { DURATIONS } from '@/lib/motionTimings';
import { MOTION } from '@/lib/animation';
import { budgetMonthCopy, budgetMonthHeld, budgetMonthKey, MilestoneCopy } from '@/lib/milestones';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';
import { useSchemeVersion } from '@/theme/SchemeBoundary';
import { useFontScale } from '@/hooks/useFontScale';
import { withPressed } from '@/lib/pressed';

interface Shown extends MilestoneCopy {
  key: number;
}

type Show = (copy: MilestoneCopy) => void;

// No provider (a unit test, a stray screen) means no note rather than a crash.
const MilestoneNoteContext = createContext<Show>(() => {});

const SHOW_MS = 4500;

/**
 * Mounted once at the root, like the undo toast. A small note with Suu drops from the top when a goal passes
 * 25/50/75/100% or a budget month closes under its limits. One at a time; a newer one replaces the last.
 */
export function MilestoneNoteProvider({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const keyRef = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setShown(null);
  }, []);

  const show = useCallback<Show>(
    (copy) => {
      keyRef.current += 1;
      if (timer.current) clearTimeout(timer.current);
      if (copy.strong) haptics.confirm();
      else haptics.tap();
      void AccessibilityInfo.announceForAccessibility(`${copy.title}. ${copy.body}`);
      setShown({ ...copy, key: keyRef.current });
      const key = keyRef.current;
      timer.current = setTimeout(dismiss, SHOW_MS);
      // Someone who set their phone to give more time to read gets it, as with the undo toast.
      void AccessibilityInfo.getRecommendedTimeoutMillis(SHOW_MS).then(
        (ms) => {
          if (ms <= SHOW_MS || key !== keyRef.current || !timer.current) return;
          clearTimeout(timer.current);
          timer.current = setTimeout(dismiss, ms);
        },
        () => {}
      );
    },
    [dismiss]
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    },
    []
  );

  return (
    <MilestoneNoteContext.Provider value={show}>
      {children}
      {shown && <NoteView key={shown.key} note={shown} onDismiss={dismiss} />}
    </MilestoneNoteContext.Provider>
  );
}

export function useMilestoneNote(): Show {
  return useContext(MilestoneNoteContext);
}

function NoteView({ note, onDismiss }: { note: Shown; onDismiss: () => void }) {
  useSchemeVersion();
  const insets = useSafeAreaInsets();
  // Enlarged text wraps to as many lines as it needs: the note is gone in seconds, so a cut line cannot be read.
  const lines = useFontScale() > theme.accessibility.reflowFontScale ? undefined : 2;
  return (
    <ReanimatedAnimated.View
      entering={FadeIn.duration(DURATIONS.slideIn).easing(MOTION.ease).reduceMotion(ReduceMotion.System)}
      exiting={FadeOut.duration(DURATIONS.rowExit).easing(MOTION.exit).reduceMotion(ReduceMotion.System)}
      // Fades as one layer, so Android never shows the card's shadow through it; the padding keeps the shadow inside
      // that layer, which is clipped to this view.
      needsOffscreenAlphaCompositing
      style={[styles.wrap, { top: insets.top + 8 - SHADOW_ROOM.top }]}
      pointerEvents="box-none"
    >
      <Pressable
        onPress={onDismiss}
        style={withPressed(styles.card)}
        accessibilityRole="button"
        accessibilityLabel={`${note.title}. ${note.body}`}
        accessibilityHint="Dismiss"
      >
        <SuuIllustration size={40} pose="default" />
        <View style={styles.copy}>
          <Text style={styles.title} numberOfLines={lines}>
            {note.title}
          </Text>
          <Text style={styles.body} numberOfLines={lines}>
            {note.body}
          </Text>
        </View>
      </Pressable>
    </ReanimatedAnimated.View>
  );
}

/**
 * The month before `now`, if it closed with every budget under its limit and has not been celebrated yet,
 * with the key to record once the note has actually been shown. Does not mark anything seen itself.
 */
async function findClosedBudgetMonth(
  now: Date,
  excludeSensitive: boolean
): Promise<{ copy: MilestoneCopy; key: string } | null> {
  const [y, m] = periodMonthOf(now).split('-').map(Number);
  const closed = periodMonthOf(new Date(y, m - 2, 1));
  const key = budgetMonthKey(closed);
  if ((await getMilestonesSeen()).includes(key)) return null;
  const budgets = await listBudgetsForMonth(closed, excludeSensitive);
  if (!budgetMonthHeld(budgets)) return null;
  return { copy: budgetMonthCopy(closed, budgets.length), key };
}

/**
 * The month before `now`, once it has closed with every budget under its limit and not yet been celebrated:
 * hands the note to `show` first and marks the month seen only once `show` says it showed it (returns true),
 * so a note that never reached the screen (the app was killed, the watcher was torn down) is offered again
 * next time.
 */
export async function showClosedBudgetMonth(
  now: Date,
  excludeSensitive: boolean,
  show: (copy: MilestoneCopy) => boolean
): Promise<boolean> {
  const found = await findClosedBudgetMonth(now, excludeSensitive);
  if (!found || !show(found.copy)) return false;
  await markMilestonesSeen([found.key]);
  return true;
}

/** Renders nothing: looks for a newly closed, under-budget month shortly after launch and each time the app returns. */
export function BudgetMonthWatcher() {
  const show = useMilestoneNote();
  const { hideAmounts } = usePrivacy();
  const showRef = useRef(show);
  const hideRef = useRef(hideAmounts);
  useEffect(() => {
    showRef.current = show;
    hideRef.current = hideAmounts;
  }, [show, hideAmounts]);

  useEffect(() => {
    let alive = true;
    let busy = false;
    // `busy`: the launch timer and an app-resume can overlap, and the month is only marked seen after
    // it is shown, so a second concurrent check would otherwise show the same note twice.
    const check = () => {
      if (busy) return Promise.resolve();
      busy = true;
      return showClosedBudgetMonth(new Date(), hideRef.current, (copy) => {
        if (!alive) return false;
        showRef.current(copy);
        return true;
      })
        .catch(() => {})
        .finally(() => {
          busy = false;
        });
    };
    const first = setTimeout(check, 1500);
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void check();
    });
    return () => {
      alive = false;
      clearTimeout(first);
      sub.remove();
    };
  }, []);

  return null;
}

/** Room around the card for its shadow (radius 16, 8 down), inside the view that fades. */
const SHADOW_ROOM = { side: 20, top: 10, bottom: 26 } as const;

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: {
      position: 'absolute',
      left: 0,
      right: 0,
      paddingHorizontal: SHADOW_ROOM.side,
      paddingTop: SHADOW_ROOM.top,
      paddingBottom: SHADOW_ROOM.bottom,
      alignItems: 'center',
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      maxWidth: 420,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.xl2,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      paddingVertical: 12,
      paddingHorizontal: 16,
      shadowColor: theme.colors.ink,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.12,
      shadowRadius: 16,
      elevation: 8,
    },
    copy: { flexShrink: 1, gap: 2 },
    title: { fontFamily: theme.font.roundedBold, fontSize: 15, color: theme.colors.ink },
    body: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted },
  })
);
