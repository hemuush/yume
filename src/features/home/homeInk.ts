import { getScheme } from '@/theme/scheme';
import { themedValue } from '@/theme/themedStyles';

// The month card's colours, taken from the logo: its sky blue for the ticks and links, its coral dot for today. Same
// shape as the sky's summaryInk (which Activity, Reports and onboarding still use) so the card can swap one for the other.
const LIGHT = {
  background: '#EDF3FD',
  panelTop: '#DDEBFF',
  panelBottom: '#F3F8FF',
  disc: '#FFFFFFB3',
  text: '#0A1430',
  secondary: '#4A5778',
  positive: '#17704A',
  negative: '#B3261E',
  link: '#2A5FC4',
  divider: '#0A143014',
  faint: '#0A143066',
  chip: '#E3EDFE',
  tick: '#1F4FA8',
  rest: '#BFD6F7',
  today: '#FC7B5E',
};
const DARK = {
  background: '#0A1020',
  panelTop: '#16284A',
  panelBottom: '#0F1A30',
  disc: '#0A102099',
  text: '#F1F4FA',
  secondary: '#B4BED4',
  positive: '#6FD6A5',
  negative: '#FF9F96',
  link: '#8FB8FF',
  divider: '#FFFFFF17',
  faint: '#F1F4FA66',
  chip: '#1A2A4A',
  tick: '#9EC5FC',
  rest: '#2B4470',
  today: '#FC7B5E',
};
/** Both modes' roles, for the contrast test. */
export const HOME_INK = { light: LIGHT, dark: DARK } as const;
export const homeInk = themedValue(() => (getScheme() === 'dark' ? DARK : LIGHT));
