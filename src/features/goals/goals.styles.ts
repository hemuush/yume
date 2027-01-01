import { StyleSheet } from 'react-native';
import { GROUP_LABEL } from '@/features/shared/groupLabel';
import { theme } from '@/constants/theme';
import { FIELD_LABEL, SECTION_GAP, SECTION_TITLE } from '@/constants/textStyles';
import { SCREEN } from '@/components/screenStyles';
import { ROW_GAP, ROW_ICON, ROW_TEXT } from '@/features/shared/rowMetrics';
import { themedStyles } from '@/theme/themedStyles';

// Shared by the Savings Goals screen and its GoalTile / AddGoalModal /
// ContributeModal / GoalDetailModal.
export const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },

    // The goals as rows, one to a line; their own rules part them.
    list: { marginHorizontal: SCREEN.gutter },
    listHeading: {
      ...SECTION_TITLE,
      marginHorizontal: SCREEN.gutter,
      marginTop: SECTION_GAP.top,
      marginBottom: SECTION_GAP.bottom,
    },
    tabsSpace: { height: 60 },
    rowSkeleton: {
      minHeight: 68,
      justifyContent: 'center',
      gap: 8,
      paddingLeft: ROW_TEXT,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.divider,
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
    // Beside a switch: centred on it, so no gap below.
    toggleLabel: FIELD_LABEL,
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: theme.space.group },
    toggleRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    noteInput: { minHeight: 56, textAlignVertical: 'top', paddingTop: 12 },
    // The three choices as plain rows, parted by rules; a filled dot marks the picked one.
    followGroup: { marginBottom: 12 },
    followOpt: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      columnGap: ROW_GAP,
      minHeight: 48,
      paddingVertical: 10,
      borderTopWidth: 1,
      borderTopColor: theme.colors.divider,
    },
    followOptFirst: { borderTopWidth: 0 },
    followDot: {
      width: ROW_ICON,
      height: ROW_ICON,
      borderRadius: ROW_ICON / 2,
      borderWidth: 1,
      borderColor: theme.colors.textSecondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    followDotOn: { borderColor: theme.colors.ink },
    followDotFill: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.ink },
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
