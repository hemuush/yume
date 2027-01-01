import { StyleSheet } from 'react-native';
import { GROUP_LABEL } from '@/features/shared/groupLabel';
import { theme } from '@/constants/theme';
import { SECTION_TITLE, SECTION_GAP } from '@/constants/textStyles';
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
      columnGap: 12,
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
    // Initials in a thin ring: no filled disc.
    tileAvatar: {
      width: 34,
      height: 34,
      borderRadius: 17,
      borderWidth: 1,
      borderColor: theme.colors.textSecondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tileInitial: { fontFamily: theme.font.bodyBold, fontSize: 11, color: theme.colors.textPrimary },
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
    // The rule between two people starts under the name, past the ring.
    personRule: {
      position: 'absolute',
      top: 0,
      start: 34 + 12,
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
    // A linked loan's thin icon; its words start where every icon row's do.
    loanIcon: { width: 20, marginRight: 8, alignItems: 'center', flexShrink: 0 },
    // The "Settle ₹X" chip under the amount.
    settleRow: { flexDirection: 'row', marginBottom: theme.space.group },
  })
);
