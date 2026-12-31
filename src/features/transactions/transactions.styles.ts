import { StyleSheet } from 'react-native';
import { GROUP_LABEL } from '@/features/shared/groupLabel';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { EYEBROW, SECTION_TITLE } from '@/constants/textStyles';
import { themedStyles } from '@/theme/themedStyles';

/** Shared by the Activity screen, its header and lists, and its sheets. */
export const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.home.background },
    errorText: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.expenseText,
      marginBottom: 8,
    },

    // Search is its own mode (see the screen's own comment) — this row
    // replaces the period pill and the Week / Month switch in the header while it is active.
    searchBarRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 2, marginBottom: 4 },
    searchBar: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 48,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.borderSoft,
    },
    searchInput: {
      flex: 1,
      fontSize: 17,
      fontFamily: theme.font.body,
      color: theme.colors.textPrimary,
      padding: 0,
    },
    searchClearButton: { marginRight: -12 },
    searchLoading: { paddingVertical: 40, alignItems: 'center' },
    // Above the results: how many matched (or that this is only the newest of more).
    searchCount: {
      paddingHorizontal: SCREEN.gutter,
      paddingBottom: 2,
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
    },
    searchSums: {
      paddingHorizontal: SCREEN.gutter,
      paddingBottom: 2,
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    searchMoreError: { marginTop: 10, marginHorizontal: SCREEN.gutter, textAlign: 'center' },
    // Search before anything is typed: what it looks at, things to try, and past searches.
    searchEmpty: { alignItems: 'center', gap: 8, paddingHorizontal: SCREEN.gutter, paddingTop: 8 },
    searchEmptyTitle: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 17,
      lineHeight: 22,
      color: theme.colors.textPrimary,
    },
    searchEmptySub: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      textAlign: 'center',
      color: theme.colors.textSecondary,
      maxWidth: 300,
    },
    searchSuggest: { alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    searchSuggestChip: {
      // Drawn 40 tall like the filter chips; the touch area stays 48 (hitSlop).
      minHeight: 40,
      paddingHorizontal: 14,
      borderRadius: theme.radius.pill,
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    searchSuggestText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    recentWrap: { alignSelf: 'stretch', marginTop: 14 },
    recentHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    recentLabel: { ...SECTION_TITLE },
    recentClear: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    recentCard: {},
    recentRow: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52 },
    // The icon's slot and the gap are the list's own, so the words and the rule start where the entries' names do.
    recentIcon: { width: 20, alignItems: 'center' },
    recentDivider: { marginLeft: 36, height: 1, backgroundColor: theme.colors.divider },
    recentText: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },

    periodBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    periodBarStacked: { flexDirection: 'column', alignItems: 'stretch' },
    periodPill: {
      flexShrink: 1,
      minHeight: 44,
      justifyContent: 'center',
      overflow: 'hidden',
      // The last arrow's own room is pulled into the margin, so the arrow stands on the gutter.
      marginRight: -13,
    },
    // The same for the first tab's padding.
    scopeTabs: { marginLeft: -15 },
    periodPillStacked: { alignSelf: 'stretch', marginRight: 0 },
    periodInner: { flexShrink: 1, flexDirection: 'row', alignItems: 'center' },
    // Stacked above the switch, the pill is the full width: the arrows go to its ends and the name between them.
    periodInnerStacked: { flexGrow: 1, flexShrink: 0 },
    periodNav: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    periodNavOff: { opacity: theme.opacity.limit },
    // The period: its name (with "Week 1 of 5" under it when that is useful). Tapping it opens the picker.
    periodTitleBtn: {
      flexShrink: 1,
      minHeight: 42,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 2,
    },
    periodTitleBtnStacked: { flexGrow: 1, justifyContent: 'center' },
    periodTitleCol: { flexShrink: 1, minWidth: 0 },
    periodTitle: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 17,
      color: theme.colors.textPrimary,
    },
    periodSub: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 14,
      color: theme.colors.textSecondary,
    },

    listArea: { flex: 1 },
    listFill: { flex: 1 },
    // Shown while a line is being moved, above the tab bar like the undo bar.
    dragHint: {
      position: 'absolute',
      left: SCREEN.gutter,
      right: SCREEN.gutter,
      minHeight: 46,
      borderRadius: 23,
      paddingHorizontal: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    dragHintText: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.onInk },
    // The one row of filters: it scrolls sideways, or wraps at large text.
    typeFilterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 4,
      marginHorizontal: SCREEN.gutter,
      gap: 6,
    },
    // Its icon stands on the gutter; the rest of its 44 dp reaches into the margin.
    filterButton: { marginLeft: -12 },
    typeScrollContent: { flexGrow: 1, minHeight: 44, alignItems: 'center' },
    typeTray: { flexGrow: 1 },
    pillWrap: { flex: 1, flexWrap: 'wrap' },
    // 44 tall whatever it holds: the 40 dp pills and chips are drawn inside it with a touch area that reaches the edges, and
    // a row that grew when a chip arrived moved the pills and the whole list under them.
    appliedFilters: {
      marginTop: 6,
      marginHorizontal: SCREEN.gutter,
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    filterGap: { height: 4 },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      // Drawn 40 tall like the type pills; the touch area stays 48 (hitSlop).
      minHeight: 40,
      maxWidth: '100%',
      paddingHorizontal: 14,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    // flexShrink: a long label or category name wraps inside the chip instead of pushing it past the screen.
    chipText: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },

    rowRefund: { fontFamily: theme.font.bodyBold, color: theme.colors.incomeText },
    // A transaction's actions, as an icon over a word each, between two fine rules (the hint text is the accessibility hint).
    quickRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: theme.colors.divider,
      marginBottom: 8,
    },
    quickBtn: {
      flexGrow: 1,
      flexBasis: 96,
      minHeight: 64,
      alignItems: 'center',
      justifyContent: 'center',
      // Tight, so that "Schedule" stays whole in a third of a 360 dp phone (see quickMinWidth).
      gap: 6,
      paddingHorizontal: 6,
      paddingVertical: 8,
    },
    quickBtnWide: { flexBasis: '100%' },
    quickIcon: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
    quickText: {
      flexShrink: 1,
      textAlign: 'center',
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    // Edit, then the bin, which turns into a red "Delete?" on the first tap.
    entryBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
    detailFoot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    detailEdit: { flexGrow: 1, flexBasis: 140, backgroundColor: theme.colors.ink },
    deleteBtn: {
      minWidth: 48,
      minHeight: 48,
      paddingVertical: 0,
      borderRadius: 24,
      paddingHorizontal: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    deleteBtnAsk: { backgroundColor: theme.colors.expenseText, borderColor: theme.colors.expenseText },
    deleteAskText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.onInk },
    // A split part's detail: the whole payment, this part in bold.
    splitCard: {
      marginBottom: 8,
      paddingVertical: 12,
      gap: 8,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.divider,
    },
    splitCardTitle: { ...EYEBROW },
    splitPart: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    splitPartName: {
      flexGrow: 1,
      flexBasis: 140,
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
    },
    splitPartAmount: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
    },
    splitPartMine: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    hintText: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      marginBottom: 8,
      lineHeight: 17,
    },
    fieldLabel: GROUP_LABEL,
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
    // The filter sheet's Clear is a quiet link under its wide Show button.
    filterClear: { borderWidth: 0 },
    filterFoot: { gap: 4 },
    searchClear: { minHeight: 48, justifyContent: 'center' },
    subGroup: {
      marginTop: -6,
      marginBottom: 14,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: theme.colors.borderSoft,
    },
    subGroupLabel: {
      fontSize: 12,
      fontFamily: theme.font.bodyBold,
      color: theme.colors.textMuted,
      marginBottom: 8,
    },
  })
);
