import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { EYEBROW, FIGURE, FIGURE_LABEL, SECTION_TITLE, SECTION_GAP } from '@/constants/textStyles';
import { HEADER } from '@/components/headerMetrics';
import { ROW_GAP, ROW_TEXT } from '@/components/rowMetrics';
import { SCREEN, tile } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

/** The even gap between Reports' blocks. */
const BLOCK_GAP = SCREEN.sectionGap;

// Shared by the Reports screen and its pieces (PeriodRow, DayCard, CategoryList, TrendChart and the rest).
export const styles = themedStyles(() =>
  StyleSheet.create({
    // What a list of rows stands on.
    tile: tile(),
    // The fine rule above a row, starting where the names start.
    rowRule: {
      position: 'absolute',
      top: 0,
      left: ROW_TEXT,
      right: 0,
      height: 1,
      backgroundColor: theme.colors.borderSoft,
    },
    // Report cards have no outer margin. The page owns their shared gutter.
    pageTabs: { paddingHorizontal: SCREEN.gutter, paddingVertical: 6 },
    scrollContent: { paddingTop: theme.layout.screenTopGap, paddingHorizontal: SCREEN.gutter },
    container: { flex: 1, backgroundColor: theme.colors.background },
    empty: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted, marginVertical: 16 },

    periodRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    periodPill: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 48,
    },
    periodArrow: {
      width: 44,
      height: 44,
      // Half the size: a true circle, like every other round icon button.
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    periodArrowOff: { opacity: theme.opacity.limit },
    tray: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 4 },
    // One white pill, as tall as the header's discs; its three buttons take the rest of their touch area from `hitSlop`.
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surface,
    },
    stepperArrow: {
      width: HEADER.disc,
      height: HEADER.disc,
      borderRadius: HEADER.disc / 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    returnPeriod: {
      flex: 1,
      minHeight: HEADER.disc,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      columnGap: 4,
      borderRadius: HEADER.disc / 2,
      paddingHorizontal: 0,
    },

    stepperLabel: {
      flexShrink: 1,
      textAlign: 'center',
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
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
    granChip: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48, paddingLeft: 8 },
    granChipText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textSecondary },
    // Shared section headings.
    storyHead: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
    },
    storyPos: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted },

    // The day open under the heatmap.
    dayCard: { ...tile(), paddingBottom: 10 },
    dayFoot: {
      marginTop: 4,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: theme.colors.borderSoft,
    },

    // Biggest spends: the period's largest single expenses, in the day card's row.
    bigBlock: { marginTop: 16, marginBottom: BLOCK_GAP },
    bigFootStrong: { fontFamily: theme.font.bodyMedium, color: theme.colors.textPrimary },

    // Trends: one line chart with a Spending / Net worth switch.
    trendCard: { gap: 12 },
    // The chart with its key.
    trendTile: { ...tile(), marginTop: 6, paddingVertical: 14, gap: 12 },
    trendHead: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'center',
      columnGap: 12,
    },
    trendTitle: { ...SECTION_TITLE },
    trendReadTray: { marginTop: 16 },
    trendRead: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },

    trendLabel: FIGURE_LABEL,
    trendFigure: { ...FIGURE, marginTop: 4 },
    howText: {
      fontFamily: theme.font.body,
      fontSize: 15,
      lineHeight: 22,
      marginBottom: 8,
      color: theme.colors.textSecondary,
    },
    trendInfo: {
      position: 'absolute',
      right: -12,
      bottom: -12,
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    trendKey: { flexDirection: 'row', alignItems: 'center', columnGap: 6 },
    trendKeyText: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 15,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textSecondary,
    },
    projectedDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.coral,
      opacity: 0.45,
    },
    trendBlock: { gap: 22 },

    // Money in and out: paired bars per month with what was kept under each, then a three-cell summary.
    flowLegend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24 },
    flowLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    flowLegendDot: { width: 8, height: 8, borderRadius: 4 },
    flowLegendText: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textSecondary },
    // Few months share the card's whole width; many keep their own and scroll.
    flowChart: { flexGrow: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 2, paddingTop: 6 },
    flowCol: { flex: 1, alignItems: 'center', gap: 6, paddingTop: 6, paddingBottom: 6 },
    flowBars: { height: 100, flexDirection: 'row', alignItems: 'flex-end', gap: 3, overflow: 'hidden' },
    flowBar: { width: 10, borderTopLeftRadius: 5, borderTopRightRadius: 5 },
    flowBarLive: { opacity: 0.55 },
    flowLabel: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
    flowLabelOn: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    // The finished months: their heading, then three facts.
    finished: { gap: 10 },
    stripCard: { ...tile(), flexDirection: 'row', paddingVertical: 12 },
    // The picked month's three figures, under the chart.
    stripInCard: { flexDirection: 'row' },
    stripCardStack: { flexDirection: 'column' },
    stripCell: {
      flex: 1,
      minWidth: 0,
      alignItems: 'center',
      paddingHorizontal: 6,
      paddingVertical: 4,
      gap: 2,
    },
    stripFull: { flex: 0 },
    stripCellStacked: { borderTopWidth: 1, borderTopColor: theme.colors.borderSoft },
    stripLabel: { ...EYEBROW, textAlign: 'center', color: theme.colors.textSecondary },
    stripValue: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyMedium,
      fontSize: 17,
      color: theme.colors.textPrimary,
    },
    stripSub: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },

    // Against your usual: each category's month beside its own earlier months.
    tracksBlock: { marginTop: BLOCK_GAP },
    trackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 56,
      paddingVertical: 10,
    },
    trackMid: { flex: 1, minWidth: 0 },
    trackTop: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      columnGap: 8,
    },
    trackBar: { height: 12, justifyContent: 'center', marginTop: 5 },
    trackRail: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: theme.colors.track },
    trackFill: { height: 6, borderRadius: 3 },
    trackMark: {
      position: 'absolute',
      top: 0,
      width: 2,
      height: 12,
      marginLeft: -2,
      borderRadius: 1,
      backgroundColor: theme.colors.today,
    },
    trackName: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    trackSub: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    trackPct: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    trackPctOver: { color: theme.colors.warnInk },
    trackFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
    trackFootText: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted },
    trackFootLink: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },

    monthTitle: { ...SECTION_TITLE, marginTop: 6 },
    monthRow: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 52,
      paddingVertical: theme.space.row,
    },
    monthName: {
      flex: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    monthAmount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },

    trendLink: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
    trendLinkText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },

    tidyNudge: { marginTop: 8, minHeight: 44, justifyContent: 'center' },
    tidyNudgeText: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    tidyNudgeLink: { fontFamily: theme.font.bodyMedium, textDecorationLine: 'underline' },
    blockTitle: { ...SECTION_TITLE, marginBottom: SECTION_GAP.bottom },

    catBar: { flexDirection: 'row', height: 12, gap: 3, marginTop: 8, marginBottom: 14 },
    catBarSeg: { flexBasis: 0, minWidth: 6, borderRadius: 6 },
    // The switches over the list: spending or income, its labels, and by category or account.
    sumCard: { gap: 10, marginBottom: 10 },
    sumKicker: { ...FIGURE_LABEL },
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
    breakdownContext: { paddingTop: 16, paddingBottom: 12, gap: 4 },
    breakdownHeading: { ...SECTION_TITLE, marginTop: 16, marginBottom: 4 },
    breakdownSummary: { alignItems: 'center', paddingTop: 8, paddingBottom: 12 },
    breakdownAmount: { ...FIGURE },
    catMain: { flex: 1, minWidth: 0 },
    catRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 52,
      columnGap: ROW_GAP,
      paddingVertical: theme.space.row,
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
    catLink: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },

    catTop: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      columnGap: 8,
      marginBottom: 1,
    },
    catLinkText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    catName: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    catDot: { width: 8, height: 8, borderRadius: 4 },
    catPct: {
      fontFamily: theme.font.body,
      fontSize: 11,
      color: theme.colors.textSecondary,
      minWidth: 38,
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
    catDelta: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 11, lineHeight: 16 },
    catStats: { flexDirection: 'row', gap: 6, alignItems: 'center' },
    catMore: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    catMoreText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },

    // day rows
    dayLoading: {},
    dayRow: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 52,
      paddingVertical: theme.space.row,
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
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    dayAmt: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    daySpinner: { paddingVertical: 24 },
    dayError: {},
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
