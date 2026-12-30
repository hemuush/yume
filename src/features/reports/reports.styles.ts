import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { SECTION_TITLE, SECTION_GAP } from '@/constants/textStyles';
import { SCREEN } from '@/components/screenStyles';
import { GLASS } from '@/components/Glass';
import { themedStyles, themedValue } from '@/theme/themedStyles';

/** Every Reports card: the app's one card (a surface, rounded, a hairline edge), without the screen margin. */
const CARD = themedValue(() => ({
  backgroundColor: theme.colors.home.surface,
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: theme.colors.home.edge,
  borderRadius: theme.radius.xl,
  ...theme.shadow.card,
}));

/** The even gap between Reports' blocks. */
const BLOCK_GAP = SCREEN.sectionGap;

// Shared by the Reports screen and its pieces (PeriodRow, DayCard, CategoryList, TrendChart and the rest).
export const styles = themedStyles(() =>
  StyleSheet.create({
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
      fontSize: 15,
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
    // Shared section headings.
    storyHead: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
    },
    storyPos: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted },

    // The day open under the heatmap.
    dayCard: { marginHorizontal: -16 },
    dayFoot: {
      marginTop: 4,
      paddingTop: 10,
      paddingHorizontal: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
    },

    // Biggest spends: the period's largest single expenses, in the day card's row.
    bigBlock: { marginBottom: BLOCK_GAP },
    bigCard: {
      ...CARD,
      paddingHorizontal: 0,
      paddingTop: 4,
      paddingBottom: 8,
      overflow: 'hidden',
    },
    bigFootStrong: { fontFamily: theme.font.bodyMedium, color: theme.colors.textPrimary },

    catSplitCaption: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textMuted,
      paddingTop: 0,
    },

    // Trends: one line chart with a Spending / Net worth switch.
    trendCard: {
      ...CARD,
      paddingHorizontal: 12,
      paddingVertical: 12,
      gap: 8,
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
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: theme.radius.md,
      paddingLeft: 12,
      paddingRight: 2,
      paddingVertical: 4,
    },
    trendRead: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 20,
      color: theme.colors.textSecondary,
    },

    trendBlock: { gap: 6 },

    // Money in and out: paired bars per month with what was kept under each, then a three-cell summary.
    flowLegend: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    flowLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    flowLegendDot: { width: 10, height: 10, borderRadius: 3 },
    flowLegendText: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    // Few months share the card's whole width; many keep their own and scroll.
    flowChart: { flexGrow: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 2, paddingTop: 6 },
    flowCol: { flex: 1, alignItems: 'center', gap: 6, paddingTop: 6, paddingBottom: 6, borderRadius: 12 },
    flowBars: { height: 100, flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
    flowBar: { width: 10, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
    flowBarEdge: {
      borderWidth: 1,
      borderBottomWidth: 0,
      borderColor: theme.colors.textMuted,
    },
    flowBarLive: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: theme.colors.ink },
    flowLabel: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted },
    flowLabelOn: { fontFamily: theme.font.bodyMedium, color: theme.colors.textPrimary },
    stripCard: {
      flexDirection: 'row',
      ...CARD,
      overflow: 'hidden',
    },
    // The picked month's three figures, inside the chart's own card: a line above them, not a second card.
    stripInCard: {
      flexDirection: 'row',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
    },
    stripCardStack: { flexDirection: 'column' },
    stripCell: { flex: 1, minWidth: 0, paddingHorizontal: 9, paddingVertical: 9, gap: 3 },
    stripFull: { flex: 0 },
    stripCellStacked: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    stripCellDivided: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.colors.borderSoft },
    stripLabel: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    stripValue: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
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
      paddingVertical: 10,
      paddingHorizontal: 0,
      minHeight: 52,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.divider,
    },
    trackMid: { flex: 1, minWidth: 0 },
    trackTop: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      columnGap: 8,
    },
    trackBar: { height: 10, justifyContent: 'center', marginTop: 2 },
    trackRail: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: theme.colors.inkHairline },
    trackFill: { height: 6, borderRadius: 3 },
    trackMark: {
      position: 'absolute',
      top: 0,
      width: 2,
      height: 10,
      marginLeft: -2,
      backgroundColor: theme.colors.ink,
    },
    trackName: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    trackSub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted, marginTop: 2 },
    trackPct: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textMuted },
    trackPctOver: { color: theme.colors.expenseText },
    trackPctUnder: { color: theme.colors.incomeText },
    trackFoot: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 48,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.divider,
    },
    trackFootText: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted },
    trackFootLink: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },

    monthRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 44,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.divider,
    },
    monthName: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    monthAmount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },

    trendLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    trendLinkText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },

    tidyNudge: {
      marginTop: 12,
      padding: 14,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.dueTint,
    },
    tidyNudgeText: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    tidyNudgeLink: { fontFamily: theme.font.bodyMedium, textDecorationLine: 'underline' },
    blockTitle: { ...SECTION_TITLE, marginBottom: SECTION_GAP.bottom },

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
    // The switches over the list: spending or income, its labels, and by category or account.
    sumCard: { gap: 4, marginBottom: 6, paddingHorizontal: 4 },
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
    breakdownContext: { gap: 4 },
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
      borderRadius: theme.radius.xl,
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
    catLink: { minHeight: 44, justifyContent: 'center', paddingVertical: 8 },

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
    catDot: { width: 10, height: 10, borderRadius: 5 },
    catPct: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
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
    catDelta: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 12 },
    catStats: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    catTrack: {
      flex: 1,
      height: 6,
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
    dayLoading: { paddingHorizontal: 12 },
    dayRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 52,
      paddingVertical: 8,
      paddingHorizontal: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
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
    dayError: { paddingHorizontal: 16 },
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
