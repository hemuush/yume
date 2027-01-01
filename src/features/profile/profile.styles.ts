import { StyleSheet } from 'react-native';
import { FIGURE_SUB } from '@/constants/textStyles';
import { GROUP_LABEL } from '@/features/shared/groupLabel';
import { theme } from '@/constants/theme';
import { fieldStyles } from '@/components/fieldStyles';
import { ROW_GAP, ROW_ICON } from '@/components/rowMetrics';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

// Shared by Profile (shell, YouSection, SettingsSection) and the account modals. Cards, rows and headings
// come from Home's visual system (screenStyles, Section); these are only what Profile adds.
export const styles = themedStyles(() =>
  StyleSheet.create({
    // Two fields side by side, wrapping to separate rows on a narrow screen or at large text.
    pairRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 },
    pairCell: { flexGrow: 1, flexBasis: 150, minWidth: 0 },

    container: { flex: 1, backgroundColor: theme.colors.background },

    // ---- the loading stand-in for the identity card ----
    skeletonIdentity: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginHorizontal: SCREEN.gutter,
    },
    skeletonText: { flex: 1, minWidth: 0, gap: 6 },
    skeletonEdit: { height: 44 },
    balancePlaceholder: { marginHorizontal: SCREEN.gutter, marginTop: 24, alignItems: 'center', gap: 12 },
    accountActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    layoutButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    tracked: { marginHorizontal: SCREEN.gutter },
    nameInput: {
      ...fieldStyles.box,
      paddingVertical: 12,
      fontFamily: theme.font.body,
      fontSize: 17,
      color: theme.colors.textPrimary,
    },

    // ---- You: accounts ----
    addLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 8 },
    addLinkText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    archivedWrap: { marginTop: 8 },
    archivedRow: {
      minHeight: 44,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      marginHorizontal: SCREEN.gutter,
    },
    archivedLabel: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textSecondary,
    },
    archivedSub: {
      flex: 1,
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },

    // ---- Settings: rows ----
    // Opens in place under the row that opened it, on the same page.
    accordionBody: {
      paddingVertical: 8,
      borderTopWidth: 1,
      borderTopColor: theme.colors.borderSoft,
    },
    pickerHint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      lineHeight: 18,
      marginBottom: 6,
    },
    pickerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: 10,
      minHeight: 48,
      paddingVertical: 7,
    },
    // Past the 44 code and its gap.
    pickerRule: { left: 54 },
    codeBubble: { width: 44, justifyContent: 'center' },
    codeText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textSecondary },

    // ---- Settings: About footer ----
    footer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 12,
      marginTop: 12,
      marginHorizontal: SCREEN.gutter,
    },
    footerLine: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
    footerName: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 11,
      color: theme.colors.textSecondary,
    },
    footerLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 4 },
    footerLinkText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    aboutFactRow: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 48,
      paddingVertical: theme.space.row,
    },
    aboutFactIcon: { width: ROW_ICON, alignItems: 'center' },
    aboutFactText: {
      flex: 1,
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textPrimary,
    },

    aboutLinkText: { flex: 1, fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },

    // ---- account modals ----
    // Above a group of choices; a text field has its own label.
    fieldLabel: GROUP_LABEL,
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: theme.space.group },
    // Choices in even cells: three to a row, or all of them in one.
    chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: theme.space.group },
    // Five to a row: with no basis all ten currency codes shared one row, too narrow for three letters.
    chipFifth: { flexBasis: '17%', flexGrow: 1 },
    // A sentence that is the sheet's own explanation, not a field's hint.
    noteText: { ...FIGURE_SUB, textAlign: 'left', marginBottom: theme.space.group },
    hintText: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginBottom: 8,
      lineHeight: 17,
    },
    errorText: {
      fontFamily: theme.font.body,
      color: theme.colors.expenseText,
      fontSize: 13,
      marginBottom: 12,
    },
  })
);
