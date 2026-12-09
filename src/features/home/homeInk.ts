import { getScheme } from '@/theme/scheme';
import { themedValue } from '@/theme/themedStyles';
import { PALETTES } from '@/theme/palette';

// The month card's colours, taken from the logo: its sky blue for the ticks and links, its coral dot for today. Same
// shape as the sky's summaryInk (which Activity, Reports and onboarding still use) so the card can swap one for the other.
const LIGHT = {
  background: '#EDF0FA',
  panelTop: '#E1E8FB',
  panelBottom: '#F6F8FD',
  disc: '#FFFFFFD9',
  // The soft light behind the ring: indigo wash, stronger on dark.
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
};
const DARK = {
  background: '#181F2A',
  panelTop: '#22334B',
  panelBottom: '#191F2B',
  disc: '#101722CC',
  glow: '#829FFF',
  glowOpacity: 0.3,
  text: PALETTES.dark.textPrimary,
  secondary: PALETTES.dark.textSecondary,
  positive: PALETTES.dark.incomeText,
  negative: PALETTES.dark.expenseText,
  link: PALETTES.dark.link,
  divider: '#FFFFFF23',
  faint: '#F5F6F866',
  chip: PALETTES.dark.home.selected,
  tick: PALETTES.dark.primary,
  rest: '#496587',
  today: PALETTES.dark.coral,
};
/** Both modes' roles, for the contrast test. */
export const HOME_INK = { light: LIGHT, dark: DARK } as const;
export const homeInk = themedValue(() => (getScheme() === 'dark' ? DARK : LIGHT));
