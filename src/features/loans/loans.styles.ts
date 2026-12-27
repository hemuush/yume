import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { FIELD_LABEL } from '@/constants/textStyles';
import { errorBannerStyles, SCREEN, flatSection } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/theme/ink';

// Shared by the Loans screen and its sheets.
export const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    ...errorBannerStyles('section'),
    // The loans of one group sit in one white card, as the rows on Budgets and Friends & family do.
    listCard: {
      marginHorizontal: SCREEN.gutter,
      overflow: 'hidden',
      borderRadius: theme.radius.xl,
      borderColor: theme.colors.home.edge,
      borderWidth: StyleSheet.hairlineWidth,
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
      borderRadius: theme.radius.xl,
      borderColor: theme.colors.home.edge,
      borderWidth: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors.home.surface,
    },
    closedDivider: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 15, color: homeInk.link },
    cardSub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted, marginTop: 4 },
    errorText: {
      fontFamily: theme.font.body,
      color: theme.colors.expenseText,
      fontSize: 13,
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
    fieldLabel: { ...FIELD_LABEL, marginBottom: 6 },
    loadError: { gap: 8, marginBottom: 12 },
    rateRow: { flexWrap: 'wrap', gap: 8 },
    rateCopy: { flexGrow: 1, flexBasis: 180, minWidth: 0 },
    rateValue: { flexShrink: 1 },
    stepLabel: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.textMuted,
      marginBottom: 6,
    },
    progressRow: { flexDirection: 'row', gap: 4, marginBottom: 12 },
    progressSeg: {
      flex: 1,
      height: 4,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surfaceAlt,
      overflow: 'hidden',
    },
    // Fades in over the segment as step 2 opens (AddLoanModal).
    progressSegOverlay: { ...StyleSheet.absoluteFill, borderRadius: theme.radius.pill },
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
