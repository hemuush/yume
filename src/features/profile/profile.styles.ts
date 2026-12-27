import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { errorBannerStyles, SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

// Shared by Profile (shell, YouSection, SettingsSection) and the account modals. Cards, rows and headings
// come from Home's visual system (screenStyles, Section); these are only what Profile adds.
export const styles = themedStyles(() =>
  StyleSheet.create({
    // Two fields side by side, wrapping to separate rows on a narrow screen or at large text.
    pairRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 },
    pairCell: { flexGrow: 1, flexBasis: 150, minWidth: 0 },

    container: { flex: 1, backgroundColor: theme.colors.background },
    ...errorBannerStyles('section'),

    // ---- the loading stand-in for the identity card ----
    skeletonIdentity: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginHorizontal: SCREEN.gutter,
    },
    skeletonText: { flex: 1, minWidth: 0, gap: 6 },
    balancePlaceholder: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 8,
      borderRadius: theme.radius.xl,
      padding: 14,
      gap: 8,
      backgroundColor: theme.colors.home.surface,
    },
    accountActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    layoutButton: {
      backgroundColor: theme.colors.home.surface,
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    nameInput: {
      minHeight: 48,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.surface,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },

    // ---- You: accounts, grouped by type ----
    addLink: {
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      borderRadius: 22,
      backgroundColor: theme.colors.primaryTint,
    },
    addLinkText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    archivedWrap: { marginTop: 8, gap: 8 },
    archivedRow: {
      minHeight: 44,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      marginHorizontal: SCREEN.gutter,
      paddingHorizontal: 4,
    },
    archivedLabel: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textSecondary,
    },
    archivedSub: { flex: 1, fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted },

    // ---- Settings: rows ----
    settingsCard: { overflow: 'hidden', ...theme.shadow.card },
    // Opens in place under the row that opened it, inside the same card.
    accordionBody: {
      paddingHorizontal: 14,
      paddingTop: 8,
      paddingBottom: 8,
      backgroundColor: theme.colors.surfaceAlt,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
    },
    pickerHint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      lineHeight: 18,
      marginBottom: 6,
    },
    pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 7 },
    codeBubble: {
      width: 44,
      minHeight: 30,
      borderRadius: 9,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    codeText: { fontFamily: theme.font.bodyBold, fontSize: 11, color: theme.colors.ink },

    // ---- Settings: About footer ----
    footer: { alignItems: 'center', paddingTop: 14, paddingBottom: 4 },
    footerLine: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'center',
      columnGap: 7,
      marginHorizontal: SCREEN.gutter,
    },
    footerName: {
      fontFamily: theme.font.roundedBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    footerSub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted },
    footerLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 4 },
    footerLinkText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.textSecondary },
    aboutCard: { padding: 12, gap: 8, marginTop: 8 },
    aboutTagline: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    aboutFacts: { gap: 8 },
    aboutFactRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    aboutFactText: {
      flex: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      lineHeight: 17,
    },

    // ---- account modals ----
    fieldLabel: {
      fontSize: 12,
      fontFamily: theme.font.bodyMedium,
      color: theme.colors.textMuted,
      marginBottom: 6,
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
    // Choices in even cells: three to a row, or all of them in one.
    chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
    chipThird: { flexBasis: '30%', flexGrow: 1 },
    chipEven: { flexBasis: 0, flexGrow: 1 },
    hintText: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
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
