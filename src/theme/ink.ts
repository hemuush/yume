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
  // The month ring: a day gone by, a day to come, and the open bead of a day with a bill due.
  tick: PALETTES.light.data,
  rest: '#B9CFEE',
  bill: '#2F61A4',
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
  tick: PALETTES.dark.data,
  rest: '#40577B',
  bill: PALETTES.dark.data,
  today: PALETTES.dark.coral,
};
/** Both modes' roles, for the contrast test. */
export const HOME_INK = { light: LIGHT, dark: DARK } as const;
export const homeInk = themedValue(() => (getScheme() === 'dark' ? DARK : LIGHT));
