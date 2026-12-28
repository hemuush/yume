import { leadingEmoji } from './categoryIcon';

/** The mark an avatar shows for a name: its first letter as a capital, or the emoji it starts with, whole. */
export function initialOf(name: string | null | undefined): string {
  const trimmed = name?.trim() ?? '';
  return leadingEmoji(trimmed) ?? (Array.from(trimmed)[0] ?? '').toUpperCase();
}
