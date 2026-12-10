import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { SECTION_TITLE, SECTION_GAP } from '@/constants/textStyles';
import { SCREEN, flatSection } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/features/home/homeInk';

// Shared by the Loans screen and every loan modal (LoanCard, LoanDetailModal, AssetModal, AccountModal,
// RateChangeModal, PrepayModal, AddLoanModal), so styling stays in one place.
export const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    errorBanner: {
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
      marginBottom: 12,
      padding: 14,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.expenseTint,
      borderWidth: theme.border.thin,
      borderColor: theme.colors.expense,
    },
    errorTitle: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.expenseText },
    errorDetail: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 3,
      lineHeight: 16,
    },
    card: { ...flatSection(), marginHorizontal: 0, marginBottom: 12, padding: 16 },
    // The loans of one group sit in one white card, as the rows on Budgets and Friends & family do.
    listCard: {
      marginHorizontal: SCREEN.gutter,
      overflow: 'hidden',
      borderRadius: 20,
      backgroundColor: theme.colors.home.surface,
    },
    // Loans that need attention, and money lent, are separate cards a little apart.
    tileStack: { marginHorizontal: SCREEN.gutter, gap: 8 },
    // Paid-off loans fold under a white card row, as Archived goals do.
    closedHeader: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginHorizontal: SCREEN.gutter,
      marginTop: 12,
      marginBottom: 6,
      paddingHorizontal: 14,
      borderRadius: 20,
      backgroundColor: theme.colors.home.surface,
    },
    closedDivider: { fontFamily: theme.font.bodyMedium, fontSize: 14.5, color: homeInk.link },
    cardSub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted, marginTop: 4 },
    errorText: {
      fontFamily: theme.font.body,
      color: theme.colors.expenseText,
      fontSize: 13,
      marginBottom: 12,
    },
    // The Overview / Schedule switch under a loan's card.
    sectionTitle: {
      ...SECTION_TITLE,
      marginTop: SECTION_GAP.top,
      marginBottom: SECTION_GAP.bottom,
    },
    hintText: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      marginTop: 4,
      marginBottom: 8,
      lineHeight: 17,
    },
    scheduleRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.borderSoft,
    },
    rowLabel: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    rowSub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted, marginTop: 2 },
    rowValue: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    // A soft pill (the app's chip language) rather than grey capitals.
    statusTag: {
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      color: theme.colors.textSecondary,
      textTransform: 'capitalize',
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.pill,
      overflow: 'hidden',
      paddingHorizontal: 8,
      paddingVertical: 2,
      marginTop: 3,
    },
    fieldLabel: {
      fontSize: 12,
      fontFamily: theme.font.roundedMedium,
      color: theme.colors.textMuted,
      marginBottom: 6,
    },
    wizardEyebrow: {
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      letterSpacing: 0.5,
      color: theme.colors.textMuted,
      marginBottom: 6,
    },
    progressRow: { flexDirection: 'row', gap: 5, marginBottom: 12 },
    progressSeg: {
      flex: 1,
      height: 4,
      borderRadius: 999,
      backgroundColor: theme.colors.surfaceAlt,
      overflow: 'hidden',
    },
    // Cross-faded in over the base segment above rather than swapped for it —
    // see AddLoanModal's own step2Fill comment.
    progressSegOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 999 },
    endDateRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 8,
      marginBottom: 8,
    },
    // Two fields side by side, wrapping to separate rows on a narrow screen or at large text.
    pairRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 },
    pairCell: { flexGrow: 1, flexBasis: 150, minWidth: 0 },
    assetRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
      marginBottom: 12,
      ...flatSection(),
    },
    assetCopy: { flex: 1, minWidth: 0 },
    assetTitle: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    assetHint: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textMuted },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
    forecast: { paddingHorizontal: 14, paddingBottom: 12, gap: 4 },
    payoffAxis: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between' },
  })
);
