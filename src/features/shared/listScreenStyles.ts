import { theme } from '@/constants/theme';

/** Styles Budgets and Categories (screens, rows, and their add/edit sheets) have in common. */
export const listScreenStyles = () => ({
  container: { flex: 1, backgroundColor: theme.colors.background },
  modalHint: {
    fontFamily: theme.font.body,
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginBottom: theme.space.group,
    lineHeight: 17,
  },
});
