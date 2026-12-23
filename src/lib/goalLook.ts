import { CATEGORY_COLOR_PALETTE } from '@/constants/theme';
import { isBuiltInIconName } from '@/lib/categoryIcon';

/** What a goal's name says it is for, and the icon that fits. The first match wins. */
const BY_NAME: [RegExp, string][] = [
  [/emergency|rainy|safety/i, 'umbrella'],
  [/\bgoa\b|beach|\btrip|travel|holiday|vacation|\btour/i, 'palm-tree'],
  [/laptop|computer|macbook|\bpc\b/i, 'laptop'],
  [/\bphone|mobile|tablet|ipad/i, 'cellphone'],
  [/course|college|school|fees?\b|exam|degree|study/i, 'school'],
  [/scooter|moped|scooty/i, 'moped'],
  [/bike|motorcycle/i, 'motorbike'],
  [/\bcar\b/i, 'car'],
  [/gift|present|diwali|birthday|christmas|\beid\b/i, 'gift'],
  [/wedding|marriage|\bring\b/i, 'ring'],
  [/house|home|\bflat\b|\brent\b/i, 'home'],
  [/repair|renovat|paint/i, 'hammer-wrench'],
  [/camera/i, 'camera'],
  [/health|hospital|medical/i, 'hospital-box'],
  [/baby|child/i, 'baby-carriage'],
];

const DEFAULT_GOAL_ICON = 'piggy-bank';

/** The icons a goal can be given, plain things people save for. */
export const GOAL_ICON_CHOICES: readonly string[] = [
  DEFAULT_GOAL_ICON,
  ...new Set(BY_NAME.map(([, icon]) => icon)),
  'airplane',
  'sofa',
  'television',
  'headphones',
  'book-open-variant',
  'party-popper',
  'bullseye-arrow',
];

export const goalIconFor = (name: string): string =>
  BY_NAME.find(([word]) => word.test(name))?.[1] ?? DEFAULT_GOAL_ICON;

/** The colour for the nth goal, so goals made one after another don't share one. */
export const goalColorAt = (seat: number): string =>
  CATEGORY_COLOR_PALETTE[seat % CATEGORY_COLOR_PALETTE.length];

/** A goal's icon and colour, never empty: a missing or damaged one falls back to the name's icon, the first colour. */
export function goalLook(goal: { name: string; icon?: string | null; color?: string | null }): {
  icon: string;
  color: string;
} {
  return {
    icon: goal.icon && isBuiltInIconName(goal.icon) ? goal.icon : goalIconFor(goal.name),
    color: goal.color && /^#[0-9a-f]{6}$/i.test(goal.color) ? goal.color : goalColorAt(0),
  };
}
