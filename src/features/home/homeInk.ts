import { getScheme } from '@/theme/scheme';
import { themedValue } from '@/theme/themedStyles';
import { PALETTES } from '@/theme/palette';

const LIGHT = {
  background: '#EDF0FA',
  panelTop: '#E1E8FB',
  panelBottom: '#F6F8FD',
  // The soft light behind the ring: indigo wash, softened on dark.
  glow: '#6E8CFF',
  glowOpacity: 0.26,
  text: PALETTES.light.textPrimary,
  secondary: PALETTES.light.textSecondary,
  positive: PALETTES.light.incomeText,
  negative: PALETTES.light.expenseText,
  link: PALETTES.light.link,
  divider: '#1822361C',
  faint: '#18223666',
  chip: PALETTES.light.home.selected,
  tick: '#2F61A4',
  rest: '#A5B9D3',
  today: '#C14B39',
  // The logo's coral itself: today's mark on Home's ring, a shape and never text.
  dot: PALETTES.light.coral,
};
const DARK = {
  background: PALETTES.dark.background,
  panelTop: '#202B40',
  panelBottom: PALETTES.dark.surface,
  glow: '#829FFF',
  glowOpacity: 0.16,
  text: PALETTES.dark.textPrimary,
  secondary: PALETTES.dark.textSecondary,
  positive: PALETTES.dark.incomeText,
  negative: PALETTES.dark.expenseText,
  link: PALETTES.dark.link,
  divider: PALETTES.dark.inkHairline,
  faint: '#F5F6F866',
  chip: PALETTES.dark.home.selected,
  tick: PALETTES.dark.primary,
  rest: '#496587',
  today: PALETTES.dark.coral,
  dot: PALETTES.dark.coral,
};
/** Both modes' roles, for the contrast test. */
export const HOME_INK = { light: LIGHT, dark: DARK } as const;
export const homeInk = themedValue(() => (getScheme() === 'dark' ? DARK : LIGHT));
