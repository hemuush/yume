import { StyleSheet } from 'react-native';
import { GROUP_LABEL } from '@/features/shared/groupLabel';
import { theme } from '@/constants/theme';
import { SECTION_GAP, SECTION_TITLE } from '@/constants/textStyles';
import { SCREEN, tile } from '@/components/screenStyles';
import { ROW_TEXT } from '@/components/rowMetrics';
import { themedStyles } from '@/theme/themedStyles';

// Shared by the Savings Goals screen and its GoalTile / AddGoalModal /
// ContributeModal / GoalDetailModal.
export const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },

    // The goals as rows on one tile; their own bars part them.
    list: { ...tile(), marginHorizontal: SCREEN.gutter },
    listHeading: {
      ...SECTION_TITLE,
      marginHorizontal: SCREEN.gutter,
      marginTop: SECTION_GAP.top,
      marginBottom: SECTION_GAP.bottom,
    },
    // The fold of archived goals, on a tile of its own under the list.
    archived: { ...tile(), marginHorizontal: SCREEN.gutter, marginTop: SECTION_GAP.top },
    archivedHeader: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderRadius: theme.radius.md,
    },
    archivedTitle: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    tabsSpace: { height: 60 },
    rowSkeleton: {
      minHeight: 68,
      justifyContent: 'center',
      gap: 8,
      paddingLeft: ROW_TEXT,
    },

    errorText: {
      fontFamily: theme.font.body,
      color: theme.colors.expenseText,
      fontSize: 13,
      marginBottom: 12,
    },
    modalHint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginBottom: theme.space.group,
      lineHeight: 17,
    },
    fieldLabel: GROUP_LABEL,
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: theme.space.group },
    noteInput: { minHeight: 56, textAlignVertical: 'top', paddingTop: 12 },
    // The three choices as plain rows, parted by rules; a filled dot marks the picked one.
    followGroup: { marginBottom: 12 },
    followOpt: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      columnGap: 12,
      minHeight: 48,
      paddingVertical: 10,
      borderTopWidth: 1,
      borderTopColor: theme.colors.divider,
    },
    followOptFirst: { borderTopWidth: 0 },
    followDot: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 1.5,
      borderColor: theme.colors.controlOff,
      alignItems: 'center',
      justifyContent: 'center',
    },
    followDotOn: { borderColor: theme.colors.data },
    followDotFill: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.data },
    followTitle: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    followSub: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    followWarn: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.warnInk,
      marginBottom: 8,
    },
    letterNote: {
      fontFamily: theme.font.body,
      fontStyle: 'italic',
      fontSize: 13,
      color: theme.colors.textSecondary,
      lineHeight: 19,
      marginBottom: 16,
    },
  })
);
