import { getScheme } from '@/theme/scheme';
import { themedValue } from '@/theme/themedStyles';

// Home's text roles on the plain page: ink and grey, one blue for links, a green and a red for status. Same shape
// as the sky's summaryInk (which Activity, Reports and onboarding still use), so the month card can swap one for the other.
const LIGHT = {
  background: '#F1F4FB',
  text: '#0F1626',
  secondary: '#4F5A78',
  positive: '#17704A',
  negative: '#B3261E',
  link: '#2D5DB0',
  divider: '#0F16261F',
  faint: '#0F162666',
  chip: '#E3EAF8',
};
const DARK = {
  background: '#0A0E17',
  text: '#E9EDF5',
  secondary: '#9AA5C0',
  positive: '#6FD6A5',
  negative: '#FF9F96',
  link: '#8FB8FF',
  divider: '#FFFFFF17',
  faint: '#E9EDF566',
  chip: '#18233B',
};
/** Both modes' roles, for the contrast test. */
export const HOME_INK = { light: LIGHT, dark: DARK } as const;
export const homeInk = themedValue(() => (getScheme() === 'dark' ? DARK : LIGHT));
