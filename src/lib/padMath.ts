import { MAX_AMOUNT_MAJOR } from '@/lib/amountLimits';

/**
 * Number-pad logic: what a key press does to the typed expression, and what it is worth. Pure, so unit-tested.
 * The expression is plain text: digits, one `.` per number, operators `+ − × ÷`, e.g. "120+45".
 */
export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | PadOperator | 'back';
type PadOperator = '+' | '−' | '×' | '÷';

const OPERATORS: readonly string[] = ['+', '−', '×', '÷'];
/** Digits allowed before the decimal point in one number — ₹99,99,99,999 is plenty. */
const MAX_WHOLE_DIGITS = 9;
const MAX_DECIMALS = 2;

const isOperator = (c: string | undefined): c is PadOperator => c !== undefined && OPERATORS.includes(c);

/** The number currently being typed — everything after the last operator. */
function lastNumber(expr: string): string {
  const parts = expr.split(/[+−×÷]/);
  return parts[parts.length - 1];
}

/** The expression after pressing `key`. Presses that would make it invalid are ignored. */
export function applyPadKey(expr: string, key: PadKey, maxDecimals = MAX_DECIMALS): string {
  if (key === 'back') return expr.slice(0, -1);

  if (isOperator(key)) {
    if (expr === '') return expr; // an amount can’t start with an operator
    // A second operator replaces the first ("12+" then "×" → "12×"); a
    // trailing "." is dropped first ("12." then "+" → "12+").
    const trimmed = isOperator(expr[expr.length - 1]) || expr.endsWith('.') ? expr.slice(0, -1) : expr;
    return trimmed === '' ? '' : trimmed + key;
  }

  const current = lastNumber(expr);
  if (key === '.') {
    if (current.includes('.')) return expr;
    return expr + (current === '' ? '0.' : '.');
  }

  // A digit.
  const [whole, decimals] = current.split('.');
  if (decimals !== undefined) {
    return decimals.length >= maxDecimals ? expr : expr + key;
  }
  if (whole === '0') return expr.slice(0, -1) + key; // "0" then "5" is "5", not "05"
  if (whole.length >= MAX_WHOLE_DIGITS) return expr;
  return expr + key;
}

/**
 * Expression value in major units, rounded to 2 dp; null if empty, divide-by-zero or not positive.
 * A trailing operator is ignored ("120+" is 120 while typing); × and ÷ bind tighter than + and −.
 */
export function evaluateAmount(expr: string): number | null {
  let s = expr;
  while (s !== '' && (isOperator(s[s.length - 1]) || s.endsWith('.'))) s = s.slice(0, -1);
  if (s === '') return null;

  const tokens = s.match(/[+−×÷]|[0-9.]+/g) ?? [];
  // First pass: fold × and ÷ into the terms they belong to.
  const terms: number[] = [];
  const signs: number[] = [];
  let term = Number(tokens[0]);
  let sign = 1;
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const n = Number(tokens[i + 1]);
    if (op === '×') term *= n;
    else if (op === '÷') {
      if (n === 0) return null;
      term /= n;
    } else {
      terms.push(term);
      signs.push(sign);
      term = n;
      sign = op === '−' ? -1 : 1;
    }
  }
  terms.push(term);
  signs.push(sign);

  const total = terms.reduce((sum, t, i) => sum + signs[i] * t, 0);
  if (!Number.isFinite(total)) return null;
  const rounded = Math.round(Number((total * 100).toPrecision(15))) / 100; // same half-up as toMinor
  return rounded > 0 && rounded <= MAX_AMOUNT_MAJOR ? rounded : null;
}

/** True when the expression is a sum rather than a single number — the screen shows it under the amount. */
export function hasOperator(expr: string): boolean {
  return /[+−×÷]/.test(expr);
}

/** A sum with room around its signs, to read rather than to type: "120+45" → "120 + 45". */
export function spacedSum(expr: string): string {
  return expr.replace(/([+−×÷])/g, ' $1 ').trim();
}

/** The pad text for an existing amount (editing an entry): 45000 minor → "450", 12345 → "123.45". */
export function exprFromMinor(minor: number): string {
  if (!Number.isFinite(minor) || minor <= 0) return '';
  return String(Math.round(minor) / 100);
}

/**
 * A pasted "1,500" or "1,00,000" without its grouping commas and spaces, so it reads as
 * a number. Only real grouping (the last group has three digits) is changed: a decimal comma stays, and the form's
 * `Number` refuses it rather than reading "12,50" as 12.
 */
export function ungroupAmount(text: string): string {
  const bare = text.replace(/\s/g, '');
  return /^\d{1,3}(,\d{2,3})*,\d{3}(\.\d*)?$/.test(bare) ? bare.replace(/,/g, '') : text;
}
