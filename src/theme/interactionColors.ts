import { theme } from '@/constants/theme';

/**
 * The ink of buttons, picked chips, switches and links: the action colour (near-black on the paper, the logo’s sky on the dark),
 * not a darkened accent. The parameter stays so callers read as before; there is one accent now and it does not tint
 * the ink.
 */
export function themeInk(_accent?: string): string {
  return theme.colors.action;
}

/**
 * Chosen tabs and chips have a readable foreground on both the pale wash and the dark blue fill.
 */
export function selectedFill(_accent: string): string {
  return theme.colors.home.selected;
}
