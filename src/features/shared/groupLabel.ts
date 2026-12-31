import type { TextStyle } from 'react-native';
import { EYEBROW } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { themedValue } from '@/theme/themedStyles';

/** The label above a group of choices in a form ("TYPE", "PAID FROM"). A text field carries its own. */
export const GROUP_LABEL = themedValue<TextStyle>(() => ({
  ...EYEBROW,
  letterSpacing: 2,
  lineHeight: 16,
  marginTop: 8,
  marginBottom: 10,
  color: theme.colors.textSecondary,
}));
