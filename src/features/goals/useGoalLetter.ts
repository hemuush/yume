import { useEffect, useRef, useState } from 'react';
import { markGoalLetterRevealed } from '@/db/savingsGoals';
import { errorMessage } from '@/lib/errorMessage';
import type { SavingsGoal } from '@/types';

export interface GoalLetter {
  /** The reached goal whose sealed note is open, or null. */
  goal: SavingsGoal | null;
  saving: boolean;
  error: string | null;
  /** Marks the note as read. `closing`: put it away even if that could not be saved; it comes back another time. */
  acknowledge: (closing?: boolean) => Promise<void>;
}

/**
 * A goal that follows its account can reach its target with no tap here (a transfer in, a salary), so its sealed note
 * opens the next time Goals is shown, once. `paused` holds it back while something else is open or amounts are hidden.
 */
export function useGoalLetter({
  goals,
  paused,
  onRevealed,
}: {
  goals: SavingsGoal[];
  paused: boolean;
  onRevealed: (goalId: string) => void;
}): GoalLetter {
  const [goal, setGoal] = useState<SavingsGoal | null>(null);
  const [deferred, setDeferred] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const running = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  useEffect(() => {
    if (paused || deferred || goal) return;
    const reached = goals.find(
      (g) => !g.archived && !!g.noteToSelf && !g.letterRevealed && g.currentAmountMinor >= g.targetAmountMinor
    );
    if (reached) {
      setError(null);
      setGoal(reached);
    }
  }, [goals, paused, deferred, goal]);

  const acknowledge = async (closing = false) => {
    if (!goal || running.current) return;
    running.current = true;
    setSaving(true);
    try {
      await markGoalLetterRevealed(goal.id);
      if (!active.current) return;
      onRevealed(goal.id);
      setGoal(null);
    } catch (e) {
      if (!active.current) return;
      if (closing) {
        setDeferred(true);
        setGoal(null);
      } else setError(errorMessage(e));
    } finally {
      running.current = false;
      if (active.current) setSaving(false);
    }
  };

  return { goal, saving, error, acknowledge };
}
