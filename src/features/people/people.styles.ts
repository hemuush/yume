import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { SECTION_TITLE, SECTION_GAP } from '@/constants/textStyles';
import { errorBannerStyles, SCREEN, flatSection } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

// Shared by the Friends & Family screen, PersonTile, and the person modals.
export const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    search: { marginHorizontal: SCREEN.gutter, marginBottom: 8 },
    // The page already pads by the top gap.
    ...errorBannerStyles('inline'),
    emptyText: {
      fontFamily: theme.font.body,
      marginHorizontal: SCREEN.gutter,
      color: theme.colors.textMuted,
      fontSize: 13,
    },
    groupTitle: SECTION_TITLE,
    // The loading placeholders.
    tileRow: { flexDirection: 'row', gap: 8, marginHorizontal: SCREEN.gutter, marginBottom: 8 },
    tileCell: { flex: 1, minWidth: 0 },
    // A white tile (StripCard) whose top strip says which way the money goes: mint they owe you, coral you owe.
    personTile: { ...flatSection(), padding: 14, overflow: 'hidden' },
    personRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
      minHeight: 54,
    },
    personDetails: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
    personDetailsStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 4 },
    personCopy: { flex: 1, minWidth: 0 },
    personCopyStacked: { flex: 0, alignSelf: 'stretch' },
    personAmount: {
      flexShrink: 1,
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      letterSpacing: -0.2,
    },
    listTitle: { ...SECTION_TITLE, marginHorizontal: SCREEN.gutter, marginTop: 12, marginBottom: 8 },
    personBalance: { flexShrink: 1, alignItems: 'flex-end' },
    personBalanceStacked: { alignItems: 'flex-start' },
    personSide: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
    tileAvatar: {
      width: 40,
      height: 40,
      borderRadius: theme.radius.xl,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tileInitial: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.textPrimary },
    tileName: {
      flexShrink: 1,
      minWidth: 0,
      fontFamily: theme.font.roundedMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    tileMeta: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
    settledHeader: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingHorizontal: 16,
    },
    settledSummary: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    quietRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    quietDivider: { borderTopWidth: 1, borderTopColor: theme.colors.divider },
    quietAvatar: {
      width: 40,
      height: 40,
      borderRadius: theme.radius.xl,
      alignItems: 'center',
      justifyContent: 'center',
    },
    quietName: {
      minWidth: 0,
      fontFamily: theme.font.roundedMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    quietSub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted },
    // The detail sheet's linked-loan and history rows: a plain divided list
    // suits a modal's inner list better than more tiles.
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.borderSoft,
    },
    moreBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.surface,
    },
    rowLabel: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    rowSub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted, marginTop: 2 },
    rowValue: { fontVariant: ['tabular-nums'], fontFamily: theme.font.bodyBold, fontSize: 15 },
    detailCopy: { flexGrow: 1, flexBasis: 120, minWidth: 0 },
    footerStack: { flexDirection: 'column', gap: 8 },
    footerStackButton: { flex: 0, width: '100%' },
    // The Settle / History switch under a person's card.
    sectionTitle: {
      ...SECTION_TITLE,
      marginTop: SECTION_GAP.top,
      marginBottom: SECTION_GAP.bottom,
    },
    fieldLabel: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textSecondary,
      marginBottom: 6,
      marginTop: 4,
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
    hintText: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      marginBottom: 8,
      lineHeight: 17,
    },
    errorText: {
      fontFamily: theme.font.bodyBold,
      color: theme.colors.expenseText,
      fontSize: 13,
      marginBottom: 12,
    },
    historyIcon: {
      width: 30,
      height: 30,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    // The "Settle ₹X" chip under the amount.
    settleRow: { flexDirection: 'row', marginTop: -4, marginBottom: 12 },
  })
);
