import { theme } from '@/constants/theme';
import { errorBannerStyles } from '@/components/screenStyles';

/** Styles Budgets and Categories (screens, rows, and their add/edit sheets) have in common. */
export const listScreenStyles = () => ({
  container: { flex: 1, backgroundColor: theme.colors.background },
  ...errorBannerStyles(),
  errorText: {
    fontFamily: theme.font.body,
    color: theme.colors.expenseText,
    fontSize: 13,
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 12,
    fontFamily: theme.font.roundedMedium,
    color: theme.colors.textMuted,
    marginBottom: 6,
  },
  modalHint: {
    fontFamily: theme.font.body,
    fontSize: 12,
    color: theme.colors.textMuted,
    marginBottom: 14,
    lineHeight: 17,
  },
});
