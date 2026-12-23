import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { CountUpAmount } from '@/components/CountUpAmount';
import { formatMoney } from '@/lib/money';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { OPENING_MS, useOpening } from './homeOpening';

/** A run: how long, and how many times the figure changes on the way. Few steps, so JavaScript stays free. */
const RUN_MS = 700;
const STEPS = 14;
/** On opening a figure starts this close to its amount. */
const OPENING_FROM = 0.7;

const wholeRupees = (minor: number) => Math.round(minor / 100) * 100;

/** Where a run stands after `step` of its steps, from fast to slow. */
export function runAt(from: number, to: number, step: number): number {
  if (step >= STEPS) return to;
  return wholeRupees(from + (to - from) * (1 - Math.pow(1 - step / STEPS, 3)));
}

/**
 * A money figure on Home that runs to its amount: a short count up as Home opens, and from the old amount to the new
 * one when it changes. It changes a dozen times and never re-fits its size on the way. Its spoken label is the real
 * amount throughout. Reduced motion shows the amount at once.
 */
export function RunningAmount({ minor, ...rest }: ComponentProps<typeof CountUpAmount>) {
  const reduce = useReduceMotion();
  const clock = useOpening();
  const [shown, setShown] = useState(() =>
    !reduce && clock.get() < OPENING_MS / 2 ? wholeRupees(minor * OPENING_FROM) : minor
  );
  const at = useRef(shown);
  useEffect(() => {
    const from = at.current;
    if (from === minor) return;
    const show = (value: number) => {
      at.current = value;
      setShown(value);
    };
    if (reduce) {
      show(minor);
      return;
    }
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      show(runAt(from, minor, step));
      if (step >= STEPS) clearInterval(timer);
    }, RUN_MS / STEPS);
    return () => clearInterval(timer);
  }, [minor, reduce]);
  return (
    <CountUpAmount
      {...rest}
      minor={reduce ? minor : shown}
      accessibilityLabel={formatMoney(minor, rest.currency)}
    />
  );
}
