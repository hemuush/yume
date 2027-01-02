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
  // The month's bar: the parts of its money (spent, saved, bills still to pay and what is free) and the edge of the
  // white free part on the pale page. The figures under the bar carry the same colours as their parts.
  barEdge: '#DCE6F5',
  shareSpent: '#8DB8F5',
  shareSaved: '#6DBE94',
  shareDue: '#E5A54A',
  shareFree: PALETTES.light.surface,
  // A faint dot, as for a day still to come (the empty scenes, the garden's month).
  rest: '#B9CFEE',
  today: '#C14B39',
  // The soft dawn behind the top of Home: a sky that fades into the page, a warm and a dusk light at its corners,
  // and the pale light the headline stands on.
  skyTop: '#C4D9FF',
  skyDawn: '#FFE9DE',
  skyDusk: '#DDD3FF',
  skyLight: '#FFFFFF',
  // A wash of the logo's coral behind what is still due.
  dueTile: '#FFE9E3',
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
  barEdge: '#2E3A50',
  shareSpent: '#7DA9E8',
  shareSaved: '#5BAE84',
  shareDue: '#D9962B',
  shareFree: PALETTES.dark.surface,
  rest: '#4A628A',
  today: PALETTES.dark.coral,
  skyTop: '#1D2D4E',
  skyDawn: '#3A2830',
  skyDusk: '#2A2547',
  skyLight: '#2B3F68',
  dueTile: '#3A2426',
};
/** Both modes' roles, for the contrast test. */
export const HOME_INK = { light: LIGHT, dark: DARK } as const;
export const homeInk = themedValue(() => (getScheme() === 'dark' ? DARK : LIGHT));
