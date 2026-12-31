import { StyleSheet } from 'react-native';
import { FIELD_LABEL } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { ROW_GAP, ROW_TEXT } from '@/features/shared/rowMetrics';
import { themedStyles } from '@/theme/themedStyles';

// Shared by the lists of scheduled entries, their rows and the sheet.
export const styles = themedStyles(() =>
  StyleSheet.create({
    modalHint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    // The Later, Paused and Not set up yet cards: rows with a hairline between.
    list: {},
    row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    rowMuted: { opacity: 0.6 },
    rowTitle: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    rowSub: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    /** The second line under a rule's title sits right under the first. */
    rowSubNext: { marginTop: 0 },
    ruleMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: ROW_GAP, minWidth: 0 },
    ruleCopy: { flex: 1, minWidth: 0 },
    ruleMainStacked: { flex: 0 },
    ruleStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
    ruleSideStacked: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingLeft: ROW_TEXT,
    },
    amountButton: { minHeight: 44, justifyContent: 'center' },
    suggestion: { paddingVertical: 8, gap: 8 },
    suggestionHead: { flexDirection: 'row', alignItems: 'center', gap: ROW_GAP },
    suggestionActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      paddingLeft: ROW_TEXT,
    },
    hide: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    ruleSide: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    ruleAmount: {
      fontFamily: theme.font.bodyMedium,
      fontVariant: ['tabular-nums'],
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    make: {
      minHeight: 36,
      justifyContent: 'center',
      paddingHorizontal: 14,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    makeText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    hint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      marginTop: 6,
      lineHeight: 17,
    },
    income: { color: theme.colors.incomeText },
    fieldLabel: { ...FIELD_LABEL, marginBottom: 6 },
    /** A line about the choice in the tabs just above it. */
    hintUnderTabs: { marginTop: -4, marginBottom: 14 },
    endDateLabel: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    // The sheet: a row's picker opened in place, and the row of next dates.
    rowPanel: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    rowPanelGrid: { paddingBottom: 12, gap: 8 },
    // One of the next dates: a fine outline, no fill.
    nextDate: { borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.borderSoft },
    upcoming: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    endDateRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      alignItems: 'center',
      minHeight: 44,
      justifyContent: 'space-between',
      marginBottom: 14,
    },
  })
);
