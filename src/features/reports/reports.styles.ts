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
  borderColor: theme.colors.borderSoft,
  borderRadius: theme.radius.xl,
}));

/** The even gap between Reports' blocks (heatmap card, day card, story cards, "Where it went"). */
const BLOCK_GAP = SCREEN.sectionGap;

// Shared by the Reports screen and its pieces (PeriodRow, HeatmapCard, DayCard, ReportInsights, CategoryBar, CategoryList, TrendChart, DayTotal).
export const styles = themedStyles(() =>
  StyleSheet.create({
    // Report cards have no outer margin. The page owns their shared gutter.
    scrollContent: { paddingTop: theme.layout.screenTopGap, paddingHorizontal: SCREEN.gutter },
    overviewPanel: {
      paddingHorizontal: 14,
      paddingTop: 4,
      marginBottom: 8,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.surface,
    },
    overviewHeading: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    overviewAction: { minHeight: 44, alignItems: 'center', flexDirection: 'row', gap: 4 },
    overviewLink: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.link },
    overviewRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
      minHeight: 48,
      paddingVertical: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
    },
    overviewDot: { width: 10, height: 10, borderRadius: 5 },
    overviewName: {
      flex: 1,
      minWidth: 60,
      fontFamily: theme.font.bodyMedium,
      fontSize: 14,
      color: theme.colors.textPrimary,
    },
    overviewAmount: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 14,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    overviewCalendar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 48,
      paddingVertical: 8,
      paddingHorizontal: 14,
      marginBottom: 8,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.home.control,
    },
    container: { flex: 1, backgroundColor: theme.colors.background },
    dimmed: { opacity: theme.opacity.disabled },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    errTitle: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.expenseText },
    errDetail: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 4,
      textAlign: 'center',
    },
    errRetry: { marginTop: 16, alignSelf: 'stretch' },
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
      ...theme.shadow.tray,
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
    // Reports' own header: a slimmer row; the arrows keep their 44 touch size.
    periodPillCompact: { minHeight: 44, paddingHorizontal: 0 },
    granChipCompact: { minHeight: 44, paddingHorizontal: 13 },
    granChipTextCompact: { fontFamily: theme.font.bodyMedium, fontSize: 13 },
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
    storyHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
    storyPos: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted },

    // The day open under the heatmap.
    dayCard: {
      ...CARD,
      paddingTop: 14,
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
      paddingHorizontal: 14,
      paddingTop: 4,
      paddingBottom: 12,
      overflow: 'hidden',
    },
    bigFoot: {
      marginTop: 4,
      paddingTop: 12,
      paddingHorizontal: 0,
      borderTopWidth: 1,
      borderTopColor: theme.colors.divider,
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
    },
    bigFootStrong: { fontFamily: theme.font.bodyMedium, color: theme.colors.textPrimary },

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

    trendBlock: { marginTop: BLOCK_GAP, gap: 12 },

    // Money in and out: paired bars per month with what was kept under each, then a three-cell summary.
    flowLegend: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    flowLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    flowLegendDot: { width: 10, height: 10, borderRadius: 3 },
    flowLegendText: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    flowChart: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, paddingTop: 6 },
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
    stripCardStack: { flexDirection: 'column' },
    stripCell: { flex: 1, minWidth: 0, paddingHorizontal: 14, paddingVertical: 11, gap: 3 },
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
      minHeight: 58,
      borderTopWidth: 1,
      borderTopColor: theme.colors.divider,
    },
    trackMid: { flex: 1, minWidth: 0 },
    trackName: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    trackSub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted, marginTop: 2 },
    trackEnd: { alignItems: 'flex-end', gap: 4 },
    trackPct: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textMuted },
    trackPctOver: { color: theme.colors.expenseText },
    trackPctUnder: { color: theme.colors.incomeText },
    trackFoot: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 48,
      paddingHorizontal: 16,
      borderTopWidth: 1,
      borderTopColor: theme.colors.divider,
    },
    trackFootText: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted },
    trackFootLink: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },

    trendLink: { alignSelf: 'flex-start', paddingVertical: 8 },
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
    blockTitle: { ...SECTION_TITLE, marginBottom: SECTION_GAP.bottom },

    catCard: {
      ...CARD,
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
    sumCard: {
      ...CARD,
      backgroundColor: theme.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: theme.radius.xl,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginBottom: 8,
    },
    sumKicker: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary, marginTop: 8 },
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
      alignItems: 'baseline',
      columnGap: 8,
      marginBottom: 8,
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
      alignItems: 'flex-start',
      minHeight: 48,
      gap: 12,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.borderSoft,
    },
    catSplitLoading: { paddingVertical: 8 },
    catSplitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingVertical: 6 },
    catSplitName: { flex: 1, fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textSecondary },
    catSplitAmt: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    catLinks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 2 },
    catLink: { minHeight: 40, justifyContent: 'center', paddingVertical: 8 },
    catMeta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, marginTop: 3 },
    // Name and amount share the row's first line; the share bar sits between them and the caption.
    catTop: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      columnGap: 8,
      marginBottom: 4,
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
    catTrack: {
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
    dayRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 58,
      paddingVertical: 8,
      paddingHorizontal: 16,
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
