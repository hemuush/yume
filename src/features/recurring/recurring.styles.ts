import { homeInk } from '@/features/home/homeInk';
import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

// Shared by the Recurring screen, the rows and RuleModal.
export const styles = themedStyles(() =>
  StyleSheet.create({
    modalHint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 18,
      color: theme.colors.textSecondary,
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    // The Running, Paused and Not set up yet cards: rows with a hairline between.
    list: { paddingVertical: 2, paddingHorizontal: 14 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    rowMuted: { opacity: 0.6 },
    rowTitle: { fontFamily: theme.font.bodyMedium, fontSize: 14.5, color: theme.colors.textPrimary },
    rowSub: {
      fontFamily: theme.font.body,
      fontSize: 12.5,
      lineHeight: 17,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    /** The second line under a rule's title sits right under the first. */
    rowSubNext: { marginTop: 0 },
    ruleMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
    ruleCopy: { flex: 1, minWidth: 0 },
    ruleMainStacked: { flex: 0 },
    ruleStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
    ruleSideStacked: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingLeft: 46,
    },
    amountButton: { minHeight: 44, justifyContent: 'center' },
    suggestion: { paddingVertical: 12, gap: 8 },
    suggestionHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    suggestionActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      paddingLeft: 46,
    },
    hide: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    ruleSide: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    ruleAmount: {
      fontFamily: theme.font.bodyMedium,
      fontVariant: ['tabular-nums'],
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    make: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: homeInk.chip,
    },
    makeText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: homeInk.link },
    hint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      marginTop: 6,
      lineHeight: 16,
    },
    income: { color: theme.colors.incomeText },
    fieldLabel: {
      fontSize: 12,
      fontFamily: theme.font.roundedMedium,
      letterSpacing: 0,
      color: theme.colors.textMuted,
      marginBottom: 6,
      marginTop: 4,
    },
    // The recurring sheet (Direction C): its tabs, a row's picker opened in
    // place, and the row of next dates.
    rowPanel: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    rowPanelGrid: { paddingHorizontal: 8, paddingBottom: 12 },
    upcomingLabel: { marginTop: 6 },
    upcoming: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    endDateRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      alignItems: 'center',
      minHeight: 44,
      justifyContent: 'space-between',
      marginTop: 8,
      marginBottom: 8,
    },
    errorText: {
      fontFamily: theme.font.body,
      color: theme.colors.expenseText,
      fontSize: 13,
      marginTop: 4,
      marginBottom: 12,
    },
  })
);
