import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';
import { getScheme } from '@/theme/scheme';
import { themedValue } from '@/theme/themedStyles';
import { PALETTES } from '@/theme/palette';

// The summary card's text roles, each paired with its own surface: a light sky in the light mode, and a deep sky in the
// dark one (a light card on a graphite page would glare). `faint` and `chip` are for bars and pills drawn on it.
const LIGHT = {
  background: '#DDE9F8',
  text: PALETTES.light.textPrimary,
  secondary: PALETTES.light.textSecondary,
  positive: PALETTES.light.incomeText,
  negative: PALETTES.light.expenseText,
  link: PALETTES.light.link,
  divider: '#18223626',
  faint: '#18223666',
  chip: '#FFFFFFB3',
};
const DARK = {
  background: '#22334B',
  text: PALETTES.dark.textPrimary,
  secondary: PALETTES.dark.textSecondary,
  positive: PALETTES.dark.incomeText,
  negative: PALETTES.dark.expenseText,
  link: PALETTES.dark.link,
  divider: '#FFFFFF2E',
  faint: '#F5F6F866',
  chip: '#FFFFFF24',
};
/** Both modes' roles, for the contrast test. */
export const SUMMARY_INK = { light: LIGHT, dark: DARK } as const;
export const summaryInk = themedValue(() => (getScheme() === 'dark' ? DARK : LIGHT));

export const LIGHT_GRADIENT = ['#EDF3FA', LIGHT.background, '#D3E2F4'] as const;
export const DARK_GRADIENT = ['#293C55', DARK.background, '#191F2B'] as const;

export function SummaryGradient() {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={getScheme() === 'dark' ? DARK_GRADIENT : LIGHT_GRADIENT}
      start={{ x: 0, y: 1 }}
      end={{ x: 1, y: 0 }}
      style={StyleSheet.absoluteFill}
    />
  );
}
