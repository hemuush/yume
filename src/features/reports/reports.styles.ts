import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { SECTION_TITLE } from '@/constants/textStyles';
import { SCREEN } from '@/components/screenStyles';
import { GLASS } from '@/components/Glass';
import { themedStyles, themedValue } from '@/theme/themedStyles';

/** Every Reports card: the app's one card (a surface, rounded, a hairline edge), without the screen margin. */
const CARD = themedValue(() => ({
  backgroundColor: theme.colors.home.surface,
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: theme.colors.borderSoft,
  borderRadius: theme.radius.xl,
}));

/** The even gap between Reports' blocks (heatmap card, day card, story cards, "Where it went"). */
const BLOCK_GAP = 10;

// Shared by the Reports screen and its pieces (PeriodRow, HeatmapCard, DayCard, CategoryBar, CategoryList, TrendChart, DayTotal).
export const styles = themedStyles(() =>
  StyleSheet.create({
    // Report cards have no outer margin. The page owns their shared gutter.
    pageTabs: {
      paddingHorizontal: SCREEN.gutter,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: 'transparent',
    },
    pageTabsScrolled: { borderBottomColor: theme.colors.divider },
    scrollContent: { paddingTop: 0, paddingHorizontal: SCREEN.gutter },
    container: { flex: 1, backgroundColor: theme.colors.background },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    errTitle: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.expenseText },
    errDetail: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 4,
      textAlign: 'center',
    },
    empty: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted, marginVertical: 16 },

    periodRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    periodPill: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 48,
      paddingHorizontal: 4,
      borderWidth: 1,
      borderColor: GLASS.edge,
      backgroundColor: GLASS.fillStrong,
      borderRadius: theme.radius.pill,
    },
    periodArrow: {
      width: 44,
      height: 44,
      // Half the size: a true circle, like every other round icon button.
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.surface,
    },
    periodArrowOff: { opacity: theme.opacity.limit },
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.colors.home.surface,
      borderRadius: 22,
    },
    stepperArrow: {
      backgroundColor: theme.colors.home.surface,
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    returnPeriod: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      borderRadius: 22,
      paddingHorizontal: 0,
    },

    stepperLabel: {
      flex: 1,
      textAlign: 'center',
      fontFamily: theme.font.bodyMedium,
      fontSize: 14,
      color: theme.colors.textPrimary,
    },
    // Shrinks and wraps rather than clipping a long custom range ("20 Dec 2025 – 4 Jan 2026").
    periodLabel: {
      flexShrink: 1,
      textAlign: 'center',
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    granChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 48,
      paddingHorizontal: 14,
      borderWidth: 1,
      borderColor: GLASS.edge,
      backgroundColor: GLASS.fillStrong,
      borderRadius: theme.radius.pill,
    },
    granChipText: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.ink },
    // The Days tab's heatmap card.

    // Shared section headings.
    storyHead: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
    },
    storyPos: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted },

    // The day open under the heatmap.
    dayCard: {
      ...CARD,
      paddingTop: 10,
      paddingBottom: 12,
      marginBottom: BLOCK_GAP,
    },
    dayCardEmbedded: {
      backgroundColor: 'transparent',
      borderWidth: 0,
      paddingTop: 0,
      paddingBottom: 0,
      marginBottom: 0,
      marginHorizontal: -16,
    },
    dayHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingHorizontal: 16,
      paddingBottom: 8,
    },
    dayHeadText: { flex: 1, minWidth: 0 },
    dayTitle: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    dayClose: {
      width: 44,
      height: 44,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.surface,
    },
    dayFoot: {
      marginTop: 4,
      paddingTop: 10,
      paddingHorizontal: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
    },

    // Weekday rhythm: seven bars, a dashed "usual day" line, and a read line.

    // Biggest spends: the period's largest single expenses, in the day card's row.
    bigBlock: { marginBottom: BLOCK_GAP },
    bigCard: {
      ...CARD,
      paddingHorizontal: 0,
      paddingTop: 4,
      paddingBottom: 8,
      overflow: 'hidden',
    },

    // Categories: how the list is grouped (by category or by account).
    catSplitCaption: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textMuted,
      paddingTop: 0,
    },

    // Trends: one line chart with a Spending / Net worth switch.
    trendCard: {
      ...CARD,
      backgroundColor: theme.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: theme.radius.xl,
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 6,
    },
    trendHead: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    trendTitle: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    trendReadTray: {
      borderRadius: 14,
      backgroundColor: theme.colors.tray,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    trendRead: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 20,
      color: theme.colors.textSecondary,
    },

    trendBlock: { gap: 6 },

    // Kept each month: one bar a month from a zero line, the running one dashed.
    flowChart: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, paddingTop: 6 },
    flowCol: { flex: 1, alignItems: 'center', gap: 6, paddingTop: 6, paddingBottom: 4, borderRadius: 12 },
    keptHead: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 6,
    },
    keptAverage: { fontFamily: theme.font.bodyBold, fontSize: 18, fontVariant: ['tabular-nums'] },
    keptAbove: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
    keptBelow: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-start', gap: 3 },
    keptBar: { width: 28, borderRadius: 6 },
    keptZero: {
      alignSelf: 'stretch',
      height: 1,
      marginVertical: -6,
      backgroundColor: theme.colors.borderSoft,
    },
    keptFigure: { fontFamily: theme.font.bodyMedium, fontSize: 11, color: theme.colors.textPrimary },
    keptAverageLine: { position: 'absolute', left: -2, right: 0, height: 2 },
    flowLabel: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted },
    flowLabelOn: { fontFamily: theme.font.bodyMedium, color: theme.colors.textPrimary },
    stripSub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted },

    // Against your usual: each category's month beside its own earlier months.
    tracksBlock: { marginTop: BLOCK_GAP },
    tracksCard: {
      ...CARD,
      paddingHorizontal: 14,
      overflow: 'hidden',
    },
    trackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 6,
      paddingHorizontal: 0,
      minHeight: 48,
      borderTopWidth: 1,
      borderTopColor: theme.colors.divider,
    },
    trackMid: { flex: 1, minWidth: 0 },
    trackName: { fontFamily: theme.font.bodyMedium, fontSize: 14.5, color: theme.colors.textPrimary },
    trackSub: { fontFamily: theme.font.body, fontSize: 12.5, color: theme.colors.textMuted, marginTop: 2 },
    trackGap: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textSecondary },
    trackGapOver: { color: theme.colors.expenseText },
    trackGapUnder: { color: theme.colors.incomeText },
    trackFoot: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 44,
      paddingHorizontal: 16,
      borderTopWidth: 1,
      borderTopColor: theme.colors.divider,
    },
    trackFootText: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted },
    trackFootLink: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },

    trendLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    trendLinkText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },

    tidyNudge: {
      marginTop: 12,
      padding: 14,
      borderRadius: 18,
      backgroundColor: theme.colors.dueTint,
    },
    tidyNudgeText: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    tidyNudgeLink: { fontFamily: theme.font.bodyMedium, textDecorationLine: 'underline' },
    blockTitle: { ...SECTION_TITLE, marginBottom: 4 },

    catCard: {
      ...CARD,
      paddingVertical: 8,
      paddingHorizontal: 14,
      overflow: 'hidden',
    },
    catBar: {
      flexDirection: 'row',
      height: 9,
      gap: 3,
      marginTop: 2,
      marginBottom: 6,
      borderRadius: 8,
      overflow: 'hidden',
    },
    // A faint inner edge keeps the palest category colours (yellow, butter, mint) readable on the white card.
    catBarSeg: {
      flexBasis: 0,
      minWidth: 3,
      borderRadius: 4,
      boxShadow: `inset 0px 0px 0px 1px ${theme.colors.inkHairline}`,
    },
    // The card over "Where it went": its title and group menu, the total and the split as one bar.
    sumCard: { gap: 4, marginBottom: 0, paddingHorizontal: 4 },
    sumKicker: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textSecondary },
    backToSummary: {
      flexDirection: 'row',
      gap: 4,
      alignItems: 'center',
      minHeight: 44,
      paddingHorizontal: 6,
    },
    summaryLink: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    sumHead: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    breakdownContext: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 8,
    },
    breakdownHeading: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
      marginTop: 12,
      marginBottom: 4,
    },
    breakdownSummary: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderRadius: 20,
      paddingHorizontal: 14,
      paddingVertical: 10,
      marginBottom: 8,
    },
    breakdownAmount: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyMedium,
      fontSize: 22,
      lineHeight: 26,
      letterSpacing: -0.2,
      color: theme.colors.textPrimary,
    },
    catMain: { flex: 1, minWidth: 0 },
    catRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 44,
      gap: 6,
      paddingVertical: 5,
      borderRadius: 10,
    },
    catSplitLoading: { paddingVertical: 8 },
    catSplitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingVertical: 6 },
    catSplitName: { flex: 1, fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textSecondary },
    catSplitAmt: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    catLinks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 2 },
    catLink: { minHeight: 44, justifyContent: 'center', paddingVertical: 8 },

    catTop: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      columnGap: 8,
      marginBottom: 1,
    },
    catChevron: { alignSelf: 'center' },
    catLinkText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    catName: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    catDot: { width: 10, height: 10, borderRadius: 5 },
    catPct: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      width: 38,
      textAlign: 'right',
    },
    // A minimum width, so the row bars end in the same place unless an amount is unusually wide.
    catAmt: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    catDelta: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 12 },
    catStats: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    catTrack: {
      flex: 1,
      height: 3,
      borderRadius: 3,
      backgroundColor: theme.colors.inkHairline,
      overflow: 'hidden',
    },
    catMore: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    catMoreText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },

    // day rows
    dayRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 44,
      paddingVertical: 4,
      paddingHorizontal: 12,
      borderTopWidth: 1,
      borderTopColor: theme.colors.divider,
    },
    dayMid: { flex: 1, minWidth: 0 },
    dayName: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    daySub: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textMuted,
      marginTop: 2,
    },
    dayAmt: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    daySpinner: { paddingVertical: 24 },
    dayEmpty: { alignItems: 'center', paddingVertical: 8, gap: 4 },
    dayTotalRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    dayTotalLabel: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textSecondary,
    },
    dayTotalValue: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
  })
);
