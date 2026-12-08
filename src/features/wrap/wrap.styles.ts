import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { EYEBROW } from '@/constants/textStyles';
import type { WrapBeat } from './wrapData';
import { themedStyles } from '@/theme/themedStyles';

/** The dot before each beat's kicker: what the beat is about, in the slice colours' deep shades. */
export function kickerTone(kind: WrapBeat['kind']): string {
  switch (kind) {
    case 'kept':
      return theme.colors.secondaryDeep;
    case 'bars':
    case 'mover':
      return theme.colors.idCoralDeep;
    case 'days':
    case 'weekDays':
      return theme.colors.idGoldDeep;
    default:
      return theme.colors.link;
  }
}

export const styles = themedStyles(() =>
  StyleSheet.create({
    root: { flex: 1, overflow: 'hidden' },
    segs: { flexDirection: 'row', gap: 4, marginHorizontal: 18 },
    seg: {
      flex: 1,
      height: 3,
      borderRadius: 2,
      backgroundColor: theme.colors.borderSoft,
      overflow: 'hidden',
    },
    segFill: { height: '100%', transformOrigin: 'left center', backgroundColor: theme.colors.action },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 8,
      marginHorizontal: 18,
      gap: 8,
    },
    topEyebrow: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textSecondary },
    topLabel: {
      fontFamily: theme.font.roundedBold,
      fontSize: 28,
      color: theme.colors.textPrimary,
      marginTop: 3,
    },
    periodRow: { marginHorizontal: 18, marginTop: 6 },
    chapters: { gap: 8, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 4 },
    chapter: {
      minHeight: 44,
      borderRadius: 22,
      paddingHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.surface,
    },
    chapterSelected: { backgroundColor: theme.colors.action },
    chapterText: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textSecondary },
    chapterTextSelected: { color: theme.colors.onInk },
    close: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: theme.colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tapArea: { flex: 1 },
    controls: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 18,
      paddingTop: 4,
      backgroundColor: theme.colors.background,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
    },
    control: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingHorizontal: 10,
      borderRadius: 22,
    },
    controlDisabled: { opacity: theme.opacity.disabled },
    controlText: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.textPrimary,
      flexShrink: 1,
    },

    // A beat fills the space under the bar: kicker at the top, the story centred below it.
    beat: { flexGrow: 1, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 22 },
    overview: { gap: 14, marginTop: 12 },
    summaryCard: {
      padding: 20,
      gap: 4,
      backgroundColor: theme.colors.home.control,
      borderColor: theme.colors.home.edge,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 24,
    },
    summaryFacts: {
      gap: 10,
      padding: 16,
      borderColor: theme.colors.borderSoft,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 20,
      backgroundColor: theme.colors.surface,
    },
    factLabel: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textSecondary },
    factValue: { fontFamily: theme.font.bodyBold, fontSize: 17, color: theme.colors.textPrimary },
    kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    kicker: { ...EYEBROW, flexShrink: 1, color: theme.colors.textSecondary, letterSpacing: 1.2 },
    // The glass card that holds a beat's chart.
    chartCard: { marginHorizontal: -4 },
    chartBody: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 16 },
    middle: { flexGrow: 1, justifyContent: 'center' },
    display: {
      fontFamily: theme.font.roundedBold,
      fontSize: 28,
      lineHeight: 34,
      color: theme.colors.textPrimary,
    },
    displaySmall: {
      fontFamily: theme.font.roundedBold,
      fontSize: 22,
      lineHeight: 28,
      color: theme.colors.textPrimary,
    },
    huge: { fontFamily: theme.font.monoBold, fontSize: 40, lineHeight: 56, color: theme.colors.textPrimary },
    body: { fontFamily: theme.font.body, fontSize: 15, lineHeight: 21, color: theme.colors.textSecondary },
    bodyStrong: { fontFamily: theme.font.monoBold, color: theme.colors.textPrimary },
    center: { textAlign: 'center' },
    gapS: { marginTop: 6 },
    gapM: { marginTop: 14 },

    ringWrap: { alignItems: 'center', marginBottom: 18 },

    bars: { gap: 4 },
    categoryChoice: { padding: 10, minHeight: 60, borderRadius: 16 },
    choiceSelected: { backgroundColor: theme.colors.surfaceAlt },
    insight: { padding: 18, borderRadius: 22, backgroundColor: theme.colors.surface },
    insightHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    insightLabel: { flex: 1, fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
    insightAmount: {
      fontFamily: theme.font.monoBold,
      fontSize: 28,
      color: theme.colors.textPrimary,
      marginVertical: 6,
    },
    hint: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary, lineHeight: 18 },
    detailLink: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, marginTop: 4 },
    detailLinkText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    calendarHeading: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      paddingBottom: 4,
    },
    daySelected: { borderWidth: 2, borderColor: theme.colors.link },
    weekSelected: { backgroundColor: theme.colors.surfaceAlt, borderRadius: 12 },
    weekDate: { fontFamily: theme.font.monoBold, fontSize: 11, color: theme.colors.textPrimary },
    replay: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      marginBottom: 12,
    },
    barHead: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      gap: 8,
      marginBottom: 6,
    },
    barName: { flex: 1, fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
    barAmount: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.monoBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    barTrack: { height: 14, borderRadius: 7, backgroundColor: theme.colors.surfaceAlt, overflow: 'hidden' },
    barFill: { height: '100%', borderRadius: 7, transformOrigin: 'left center' },

    cal: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 },
    calSlot: { width: `${100 / 7}%`, padding: 3 },
    calCell: {
      aspectRatio: 1,
      borderRadius: 8,
      backgroundColor: theme.colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    calFill: { ...StyleSheet.absoluteFill, backgroundColor: theme.colors.idGoldDeep },
    calRing: { ...StyleSheet.absoluteFill, borderRadius: 8, borderWidth: 2.5, borderColor: theme.colors.ink },
    calDay: { fontFamily: theme.font.mono, fontSize: 11, color: theme.colors.textPrimary },

    moverRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },

    week: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 170 },
    weekCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 6, height: '100%' },
    weekBar: { width: '100%', flex: 1, borderRadius: 8, transformOrigin: 'center bottom' },
    weekDay: { fontFamily: theme.font.mono, fontSize: 11, color: theme.colors.textSecondary },

    // The closing card: the period in short, made to be shared as an image.
    finalMiddle: { flexGrow: 1, justifyContent: 'center' },
    card: { marginTop: 16, padding: 12, borderRadius: 30, overflow: 'hidden' },
    cardBody: { padding: 18, paddingTop: 22 },
    cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    cardKicker: { ...EYEBROW, color: theme.colors.textMuted },
    cardTotal: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.monoBold,
      fontSize: 34,
      lineHeight: 40,
      color: theme.colors.textPrimary,
      marginTop: 6,
    },
    cardLine: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textSecondary },
    cardRows: { gap: 8, marginTop: 14 },
    cardRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cardDot: { width: 9, height: 9, borderRadius: 5 },
    cardName: { flex: 1, fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textPrimary },
    cardAmount: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.monoBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    cardBrand: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    cardBrandText: { fontFamily: theme.font.roundedBold, fontSize: 12, color: theme.colors.textPrimary },
    actions: { flexDirection: 'row', gap: 8 },
    action: { flex: 1 },
  })
);
