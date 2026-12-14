import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { softShadow } from '@/components/screenStyles';
import { themedValue } from '@/theme/themedStyles';

export const planWorkspaceCard = themedValue(() => ({
  marginHorizontal: 16,
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: theme.colors.home.edge,
  borderRadius: theme.radius.xl,
  backgroundColor: theme.colors.home.surface,
  ...softShadow(),
}));
