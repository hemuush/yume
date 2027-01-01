import { StyleSheet } from 'react-native';
import { GROUP_LABEL } from '@/features/shared/groupLabel';
import { FIELD_LABEL, FIGURE_SUB, SECTION_GAP } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { SCREEN, tile } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

// Shared by the Loans screen and its sheets.
export const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    list: { ...tile(), marginHorizontal: SCREEN.gutter },
    // A list inside a sheet.
    tile: tile(),
    rowRule: { borderTopWidth: 1, borderTopColor: theme.colors.borderSoft },
    // Paid-off loans fold under the head of a tile of their own.
    closed: { ...tile(), marginHorizontal: SCREEN.gutter, marginTop: SECTION_GAP.top },
    closedHeader: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderRadius: theme.radius.md,
    },
    closedDivider: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    errorText: {
      fontFamily: theme.font.body,
      color: theme.colors.expenseText,
      fontSize: 13,
    },
    // The loan's three facts, over its tile.
    facts: { marginTop: 4, marginBottom: 16 },
    hintText: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 4,
      marginBottom: 8,
      lineHeight: 17,
    },
    scheduleRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: theme.space.row,
    },
    rowLabel: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    rowSub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    rowValue: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    statusTag: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
      textTransform: 'capitalize',
    },
    fieldLabel: GROUP_LABEL,
    question: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
      marginBottom: theme.space.group,
    },
    // A sheet's opening sentence.
    lead: { ...FIGURE_SUB, textAlign: 'left', marginBottom: theme.space.group },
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
      backgroundColor: theme.colors.track,
      overflow: 'hidden',
    },
    // Fades in over the segment as step 2 opens (AddLoanModal).
    progressSegOverlay: { ...StyleSheet.absoluteFill, borderRadius: theme.radius.pill },
    // Two fields side by side, wrapping to separate rows on a narrow screen or at large text.
    pairRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 },
    pairCell: { flexGrow: 1, flexBasis: 150, minWidth: 0 },
    // A field's own label beside one, so the two are on one line, and the tabs in the middle of the field's height.
    pairLabel: { ...FIELD_LABEL, marginBottom: 8 },
    assetRow: {
      ...tile(),
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      paddingVertical: 10,
      marginBottom: 12,
    },
    assetCopy: { flex: 1, minWidth: 0 },
    assetTitle: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    assetHint: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textMuted },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: theme.space.group },
    forecast: { paddingBottom: 12, gap: 4 },
    payoffAxis: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between' },
  })
);
