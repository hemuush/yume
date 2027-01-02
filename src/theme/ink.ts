import { getScheme } from './scheme';
import { themedValue } from './themedStyles';
import { PALETTES } from './palette';

const LIGHT = {
  background: '#EDF0FA',
  panelTop: '#E1E8FB',
  panelBottom: PALETTES.light.surface,
  text: PALETTES.light.textPrimary,
  secondary: PALETTES.light.textSecondary,
  positive: PALETTES.light.incomeText,
  negative: PALETTES.light.expenseText,
  link: PALETTES.light.link,
  divider: '#1822361C',
  faint: '#18223666',
  chip: PALETTES.light.home.selected,
  // The money ring: its pale track, the shares of the month's money on it (spent, saved, bills still to pay and what
  // is free), the thin line of the days gone inside it with its track, and the white rim on today's dot and the picked
  // day's. The figures beside the ring carry the same colours as their shares.
  ringTrack: '#E1EAF7',
  shareSpent: '#8DB8F5',
  shareSaved: '#6DBE94',
  shareDue: '#E5A54A',
  shareFree: PALETTES.light.surface,
  // A faint dot, as for a day still to come (the empty scenes, the garden's month).
  rest: '#B9CFEE',
  line: '#5A86C2',
  lineTrack: '#DCE6F5',
  rim: '#FFFFFF',
  today: '#C14B39',
};
const DARK = {
  background: PALETTES.dark.background,
  panelTop: '#202B40',
  panelBottom: PALETTES.dark.surface,
  text: PALETTES.dark.textPrimary,
  secondary: PALETTES.dark.textSecondary,
  positive: PALETTES.dark.incomeText,
  negative: PALETTES.dark.expenseText,
  link: PALETTES.dark.link,
  divider: PALETTES.dark.inkHairline,
  faint: '#F5F6F866',
  chip: PALETTES.dark.home.selected,
  ringTrack: '#2A3447',
  shareSpent: '#7DA9E8',
  shareSaved: '#5BAE84',
  shareDue: '#D9962B',
  shareFree: PALETTES.dark.surface,
  rest: '#4A628A',
  line: '#9EC5FC',
  lineTrack: '#2E3A50',
  rim: '#FFFFFF',
  today: PALETTES.dark.coral,
};
/** Both modes' roles, for the contrast test. */
export const HOME_INK = { light: LIGHT, dark: DARK } as const;
export const homeInk = themedValue(() => (getScheme() === 'dark' ? DARK : LIGHT));
