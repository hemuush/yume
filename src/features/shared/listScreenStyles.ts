import { FIELD_LABEL } from '@/constants/textStyles';
import { theme } from '@/constants/theme';

/** Styles Budgets and Categories (screens, rows, and their add/edit sheets) have in common. */
export const listScreenStyles = () => ({
  container: { flex: 1, backgroundColor: theme.colors.background },
  fieldLabel: { ...FIELD_LABEL, marginBottom: 6 },
  modalHint: {
    fontFamily: theme.font.body,
    fontSize: 12,
    color: theme.colors.textMuted,
    marginBottom: 14,
    lineHeight: 17,
  },
});
