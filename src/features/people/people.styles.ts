import { StyleSheet } from 'react-native';
import { GROUP_LABEL } from '@/features/shared/groupLabel';
import { theme } from '@/constants/theme';
import { SECTION_TITLE, SECTION_GAP } from '@/constants/textStyles';
import { ROW_GAP, ROW_ICON, ROW_TEXT } from '@/components/rowMetrics';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

// Shared by the Friends & Family screen, PersonTile, and the person modals.
export const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    search: { marginHorizontal: SCREEN.gutter, marginBottom: 8 },
    emptyText: {
      fontFamily: theme.font.body,
      color: theme.colors.textMuted,
      fontSize: 13,
    },
    personRow: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      paddingVertical: theme.space.row,
      minHeight: 54,
    },
    personDetails: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
    personDetailsStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 4 },
    personCopy: { flex: 1, minWidth: 0 },
    personCopyStacked: { flex: 0, alignSelf: 'stretch' },
    personAmount: {
      flexShrink: 1,
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
    },
    listTitle: {
      ...SECTION_TITLE,
      marginHorizontal: SCREEN.gutter,
      marginTop: SECTION_GAP.top,
      marginBottom: SECTION_GAP.bottom,
    },
    personBalance: { flexShrink: 1, alignItems: 'flex-end' },
    personBalanceStacked: { alignItems: 'flex-start' },
    personSide: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    // Initials on the badge every list row starts with.
    tileAvatar: {
      width: ROW_ICON,
      height: ROW_ICON,
      borderRadius: ROW_ICON / 2,
      backgroundColor: theme.colors.primaryTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tileInitial: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.link },
    tileName: {
      flexShrink: 1,
      minWidth: 0,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    tileMeta: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    settledHeader: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    settledSummary: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    // The rule between two people starts under the name, past the badge.
    personRule: {
      position: 'absolute',
      top: 0,
      start: ROW_TEXT,
      end: 0,
      height: 1,
      backgroundColor: theme.colors.divider,
    },
    rowDivider: { borderTopWidth: 1, borderTopColor: theme.colors.divider },
    // The detail sheet's linked-loan and history rows: a plain divided list
    // suits a modal's inner list better than more tiles.
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      paddingVertical: theme.space.row,
      minHeight: 52,
    },
    moreBtn: {
      width: 44,
      height: 44,
      marginRight: -8,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowLabel: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    rowSub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    rowValue: { fontVariant: ['tabular-nums'], fontFamily: theme.font.bodyMedium, fontSize: 15 },
    detailCopy: { flexGrow: 1, flexBasis: 120, minWidth: 0 },
    footerStack: { flexDirection: 'column', gap: 8 },
    footerStackButton: { flex: 0, width: '100%' },
    sectionTitle: {
      ...SECTION_TITLE,
      marginTop: SECTION_GAP.top,
      marginBottom: SECTION_GAP.bottom,
    },
    fieldLabel: GROUP_LABEL,
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: theme.space.group },
    hintText: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginBottom: 8,
      lineHeight: 17,
    },
    // Between the name field and its Save button.
    nameError: { marginBottom: 8 },
    // The "Settle ₹X" chip under the amount.
    settleRow: { flexDirection: 'row', marginBottom: theme.space.group },
  })
);
