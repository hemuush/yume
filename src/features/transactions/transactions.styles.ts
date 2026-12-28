import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { EYEBROW } from '@/constants/textStyles';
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
      paddingHorizontal: 14,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
    },
    searchInput: {
      flex: 1,
      fontSize: 15,
      fontFamily: theme.font.body,
      color: theme.colors.textPrimary,
      padding: 0,
    },
    searchLoading: { paddingVertical: 40, alignItems: 'center' },
    // Above the results: how many matched (or that this is only the newest of more).
    searchCount: {
      paddingHorizontal: 16,
      paddingBottom: 2,
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
    },
    // Search before anything is typed: what it looks at, things to try, and past searches.
    searchEmpty: { alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 8 },
    searchEmptyTitle: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.textPrimary },
    searchEmptySub: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      textAlign: 'center',
      color: theme.colors.textMuted,
      maxWidth: 280,
    },
    searchSuggest: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
    searchSuggestChip: {
      // Drawn 40 tall like the filter chips; the touch area stays 48 (hitSlop).
      minHeight: 40,
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      justifyContent: 'center',
      backgroundColor: theme.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
    },
    searchSuggestText: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textSecondary },
    recentWrap: { alignSelf: 'stretch', marginTop: 8, gap: 6 },
    recentHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 4,
    },
    recentLabel: { ...EYEBROW, color: theme.colors.textMuted },
    recentClear: { fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.link },
    recentCard: {
      borderRadius: theme.radius.xl,
      paddingHorizontal: 14,
      backgroundColor: theme.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
    },
    recentRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
    recentDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    recentText: { flex: 1, fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textPrimary },

    periodBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    periodBarStacked: { flexDirection: 'column', alignItems: 'stretch' },
    periodPill: {
      flexShrink: 1,
      minHeight: 44,
      justifyContent: 'center',
      overflow: 'hidden',
    },
    periodPillStacked: { alignSelf: 'stretch' },
    periodInner: { flexShrink: 1, flexDirection: 'row', alignItems: 'center' },
    // Stacked above the switch, the pill is the full width: the arrows go to its ends and the name between them.
    periodInnerStacked: { flexGrow: 1, flexShrink: 0 },
    periodNav: { width: 32, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    // The back arrow starts on the page's left edge, in line with the figure under it.
    periodNavBack: { alignItems: 'flex-start' },
    periodNavOff: { opacity: theme.opacity.limit },
    // The period: its name (with "Week 1 of 5" under it when that is useful) and a chevron that says it opens the picker.
    periodTitleBtn: {
      flexShrink: 1,
      minWidth: 88,
      minHeight: 42,
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 2,
    },
    periodTitleBtnStacked: { flexGrow: 1, justifyContent: 'center' },
    periodTitleCol: { flexShrink: 1, minWidth: 0, alignItems: 'center' },
    periodTitle: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      lineHeight: 19,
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
      left: 20,
      right: 20,
      minHeight: 46,
      borderRadius: 23,
      paddingHorizontal: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    dragHintText: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.onInk },
    // The one row of filters: it scrolls sideways, or wraps at large text.
    typeFilterBar: {
      marginTop: 4,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
    },
    // The tabs' words start 16 in (10 + their own 6), and the filter icon ends 16 from the right.
    typeFilterRow: { flexDirection: 'row', alignItems: 'center', marginLeft: 10, marginRight: 4, gap: 6 },
    typeScrollContent: { flexGrow: 1, minHeight: 44, alignItems: 'center' },
    typeTabs: { flexGrow: 1 },
    pillWrap: { flex: 1, flexWrap: 'wrap' },
    // 44 tall whatever it holds: the 40 dp pills and chips are drawn inside it with a touch area that reaches the edges, and
    // a row that grew when a chip arrived moved the pills and the whole list under them.
    appliedFilters: { marginTop: 8, marginHorizontal: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    filterGap: { height: 4 },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      // Drawn 40 tall like the type pills; the touch area stays 48 (hitSlop).
      minHeight: 40,
      maxWidth: '100%',
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.home.selected,
    },
    // flexShrink: a long label or category name wraps inside the chip instead of pushing it past the screen.
    chipText: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.link,
    },

    rowRefund: { fontFamily: theme.font.bodyBold, color: theme.colors.incomeText },
    // A transaction's actions, as three compact buttons under its card (the hint text is the accessibility hint).
    quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
    quickBtn: {
      flexGrow: 1,
      flexBasis: 96,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 10,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
    },
    quickBtnWide: { flexBasis: '100%' },
    quickIcon: {
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.control,
    },
    quickText: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.textPrimary,
    },
    // Edit, then the bin, which turns into a red "Delete?" on the first tap.
    entryBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
    detailFoot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    detailEdit: { flexGrow: 1, flexBasis: 140 },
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
      backgroundColor: theme.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
    },
    deleteBtnAsk: { backgroundColor: theme.colors.expenseText, borderColor: theme.colors.expenseText },
    deleteAskText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.onInk },
    // A split part's detail: the whole payment, this part in bold.
    splitCard: {
      marginBottom: 8,
      paddingHorizontal: 14,
      paddingVertical: 10,
      gap: 8,
      backgroundColor: theme.colors.home.surface,
      borderColor: theme.colors.home.edge,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: theme.radius.lg,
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
    fieldLabel: {
      fontSize: 12,
      fontFamily: theme.font.bodyMedium,
      color: theme.colors.home.secondaryText,
      marginBottom: 6,
      marginTop: 8,
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
    // The filter sheet's Clear sits small beside its wide Show button.
    filterClear: { flexGrow: 1, flexBasis: 140, paddingHorizontal: 18 },
    filterFoot: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    filterApply: { flexGrow: 1, flexBasis: 140 },
    searchClear: { minHeight: 48, justifyContent: 'center' },
    subGroup: {
      marginTop: -6,
      marginBottom: 14,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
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
