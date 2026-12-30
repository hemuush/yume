import { ScaleButton } from '@/components/ScaleButton';
import { useCallback, useMemo, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View, ScrollView, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import ReanimatedAnimated from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SegmentedControl } from '@/components/SegmentedControl';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { SCREEN } from '@/components/screenStyles';
import { SkyHeader } from '@/components/SkyHeader';
import { HomeWallpaper } from '@/components/HomeWallpaper';
import { showAlert } from '@/components/AppDialog';
import { SECTION_TITLE } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { useAccent } from '@/theme/AccentContext';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useAppLock } from '@/lib/AppLockContext';
import { authenticate } from '@/lib/appLock';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { useStacked } from '@/hooks/useStacked';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { errorMessage } from '@/lib/errorMessage';
import { isIsoDate, toLocalIsoDate } from '@/lib/date';
import { shareTempFile } from '@/lib/shareTempFile';
import { generateExportWorkbookBytes } from '@/lib/exportExcel';
import { generateReportPdf } from '@/lib/exportPdf';
import { MONTH_SHORT, ReportPeriod, periodFileStem, periodLabel, periodOfRange } from '@/lib/report/period';
import { getDefaultCurrency } from '@/db/settings';
import { EntryMonth, listEntryMonths, readRangePreview } from '@/db/exportSummary';
import { monthSpan, openPeriod, previewFor, stepPeriod } from './exportChoice';
import { formatMoney } from '@/lib/money';
import { homeInk } from '@/theme/ink';
import { themedStyles } from '@/theme/themedStyles';

type Format = 'pdf' | 'excel';

/**
 * Settings › Export: one month, one year, one April to March year or everything, as a themed PDF report or an
 * Excel workbook. From Reports (`?from=&to=`) it opens on the period shown there. Built on the phone from the local database and handed to the share sheet; nothing is sent.
 */
export default function ExportScreen() {
  const insets = useSafeAreaInsets();
  const stacked = useStacked();
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('export');
  const { accent, secondary, dot } = useAccent();
  const { lockEnabled } = useAppLock();
  const { hideAmounts } = usePrivacy();
  const [months, setMonths] = useState<EntryMonth[]>([]);
  const { from, to } = useLocalSearchParams<{ from?: string; to?: string }>();
  const [period, setPeriod] = useState<ReportPeriod | null>(() =>
    isIsoDate(from) && isIsoDate(to) && from <= to ? periodOfRange(from, to) : null
  );
  // The range Reports was showing, kept so it can be picked again, and what it holds.
  const [range] = useState(() => (period?.kind === 'range' ? period : null));
  // What Reports asked for, until something else is picked: said when it has no entries, so another period is never
  // exported in its place unnoticed.
  const [asked, setAsked] = useState(period);
  const pick = (next: ReportPeriod) => {
    setAsked(null);
    setPeriod(next);
  };
  const [rangePreview, setRangePreview] = useState({ count: 0, spentMinor: 0 });
  const [format, setFormat] = useState<Format>('pdf');
  const [busy, setBusy] = useState(false);
  const today = toLocalIsoDate(new Date());

  const load = useCallback(async () => {
    const cur = await getDefaultCurrency();
    const [list, inRange] = await Promise.all([
      listEntryMonths(cur, hideAmounts),
      range ? readRangePreview(cur, range, hideAmounts) : null,
    ]);
    setMonths(list);
    if (inRange) setRangePreview(inRange);
    // Keep a still-valid choice across reloads; otherwise open on the latest month.
    setPeriod((old) =>
      old && (old.kind === 'all' || (old.kind === 'range' ? inRange : previewFor(list, old))?.count !== 0)
        ? old
        : openPeriod(list, old?.kind ?? 'month', today)
    );
  }, [today, hideAmounts, range]);
  const { loaded, hasData, loadError, reload } = useScreenLoad(load);

  const preview = useMemo(
    () =>
      !period
        ? { count: 0, spentMinor: 0 }
        : period.kind === 'range'
          ? rangePreview
          : previewFor(months, period),
    [months, period, rangePreview]
  );
  const askedEmpty =
    loaded && asked && (asked.kind === 'range' ? rangePreview : previewFor(months, asked)).count === 0;
  const older = period ? stepPeriod(months, period, -1) : null;
  const newer = period ? stepPeriod(months, period, 1) : null;

  const create = useSaveOnce(async () => {
    if (!period) return;
    setBusy(true);
    try {
      // An export is the whole of someone's finances in plain text: with app lock on, the phone's unlock first.
      if (lockEnabled && !(await authenticate().catch(() => false))) return;
      const stem = periodFileStem(period);
      if (format === 'pdf') {
        const { bytes } = await generateReportPdf(
          period,
          { primary: accent, secondary, dot },
          { hideSavings: hideAmounts }
        );
        await shareTempFile(`${stem}-report.pdf`, bytes, {
          mimeType: 'application/pdf',
          dialogTitle: `Yume report · ${periodLabel(period)}`,
        });
      } else {
        const bytes = await generateExportWorkbookBytes(period);
        await shareTempFile(`${stem}.xlsx`, bytes, {
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          dialogTitle: `Yume export · ${periodLabel(period)}`,
        });
      }
    } catch (e) {
      showAlert('Couldn’t create the export', errorMessage(e));
    } finally {
      setBusy(false);
    }
  });

  // The six newest months with entries, as chips to jump straight to one.
  const recent = useMemo(
    () =>
      months
        .map((m) => m.month)
        .sort()
        .reverse()
        .slice(0, 6)
        .map((m) => ({ year: Number(m.slice(0, 4)), month: Number(m.slice(5)) })),
    [months]
  );
  const spansYears = recent.length > 1 && recent[0].year !== recent[recent.length - 1].year;
  if (loadError && !hasData) {
    return <ScreenLoadError title="Export" message={loadError} onRetry={() => void reload()} />;
  }

  const kind = period?.kind ?? 'month';
  const stepped = kind !== 'all' && kind !== 'range';
  const empty = loaded && months.length === 0;
  const title = !period ? '' : period.kind === 'all' ? monthSpan(months) : periodLabel(period);
  const stepper = (dir: -1 | 1, to: ReportPeriod | null) => (
    <ScaleButton
      onPress={() => !busy && to && pick(to)}
      disabled={busy || !to}
      accessibilityRole="button"
      accessibilityLabel={dir === -1 ? 'Earlier' : 'Later'}
      accessibilityState={{ disabled: busy || !to }}
      hitSlop={8}
      style={[styles.step, (busy || !to) && styles.stepOff]}
    >
      <Feather
        name={dir === -1 ? 'chevron-left' : 'chevron-right'}
        size={20}
        color={theme.colors.textPrimary}
      />
    </ScaleButton>
  );

  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <SkyHeader collapse={collapse} listInset={headerHeight} title="Export" showBack wallpaper />
      <ReanimatedAnimated.ScrollView
        style={styles.scroll}
        ref={scrollRef}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: headerHeight,
            paddingBottom: 24,
          },
        ]}
      >
        {loadError && (
          <ScreenLoadError
            title="your months"
            message={loadError}
            onRetry={() => void reload()}
            embedded
            placement="section"
          />
        )}
        <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={styles.card}>
          <SegmentedControl
            options={[
              { label: 'Month', value: 'month' },
              { label: 'Year', value: 'year' },
              { label: 'Apr–Mar', value: 'fy' },
              { label: 'All time', value: 'all' },
            ]}
            value={kind === 'range' ? null : kind}
            onChange={(next) => pick(openPeriod(months, next, today))}
            disabled={busy || empty}
          />
          <View style={styles.stepper}>
            {stepped && stepper(-1, older)}
            <Text style={styles.period} accessibilityLiveRegion="polite">
              {title}
            </Text>
            {stepped && stepper(1, newer)}
          </View>
          {kind === 'month' && recent.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.strip}
              accessibilityRole="radiogroup"
            >
              {recent.map((m) => {
                const on = period?.kind === 'month' && period.year === m.year && period.month === m.month;
                return (
                  <ScaleButton
                    key={`${m.year}-${m.month}`}
                    onPress={() => !busy && !on && pick({ kind: 'month', year: m.year, month: m.month })}
                    disabled={busy}
                    accessibilityRole="radio"
                    accessibilityLabel={`${MONTH_SHORT[m.month - 1]} ${m.year}`}
                    accessibilityState={{ checked: on, selected: on, disabled: busy }}
                    style={[styles.stripChip, on && styles.stripChipOn]}
                  >
                    <Text style={[styles.stripText, on && styles.stripTextOn]}>
                      {MONTH_SHORT[m.month - 1]}
                      {spansYears ? ` ${m.year}` : ''}
                    </Text>
                  </ScaleButton>
                );
              })}
            </ScrollView>
          )}
          {askedEmpty && !empty && (
            <Text style={styles.askedEmpty} accessibilityLiveRegion="polite">
              {`Nothing in ${periodLabel(asked)}, so this is the latest with entries.`}
            </Text>
          )}
          {range && kind !== 'range' && rangePreview.count > 0 && (
            <ScaleButton
              onPress={() => pick(range)}
              disabled={busy}
              accessibilityRole="button"
              style={styles.backToRange}
            >
              <Text style={styles.stripText}>{`Back to ${periodLabel(range)}`}</Text>
            </ScaleButton>
          )}
          <View style={[styles.facts, stacked && styles.factsStacked]}>
            <View style={[styles.fact, stacked && styles.factStacked]}>
              <Text style={styles.factLabel}>Entries</Text>
              <Text style={styles.factValue}>{loaded && !empty ? preview.count.toLocaleString() : '—'}</Text>
            </View>
            <View style={[styles.fact, stacked ? styles.factStacked : styles.factDivider]}>
              <Text style={styles.factLabel}>Spent</Text>
              <Text style={styles.factValue} numberOfLines={1} adjustsFontSizeToFit>
                {loaded && !empty ? formatMoney(preview.spentMinor) : '—'}
              </Text>
            </View>
          </View>
        </LinearGradient>

        <Text style={styles.label} accessibilityRole="header">
          File type
        </Text>
        <View style={styles.formats} accessibilityRole="radiogroup">
          {(
            [
              { value: 'pdf', title: 'PDF report', hint: 'To read or print', icon: 'file-text' },
              {
                value: 'excel',
                title: 'Excel file',
                hint: 'To sort and filter',
                icon: 'grid',
              },
            ] as const
          ).map((choice) => {
            const on = format === choice.value;
            return (
              <ScaleButton
                key={choice.value}
                onPress={() => setFormat(choice.value)}
                disabled={busy}
                accessibilityRole="radio"
                accessibilityLabel={choice.title}
                accessibilityHint={choice.hint}
                accessibilityState={{ checked: on, selected: on, disabled: busy }}
                style={[styles.format, stacked && styles.fullWidth, on && styles.formatSelected]}
              >
                <View
                  style={[
                    styles.formatIcon,
                    { backgroundColor: choice.value === 'pdf' ? theme.colors.idCoral : theme.colors.idSage },
                  ]}
                >
                  <Feather name={choice.icon} size={18} color={theme.colors.ink} />
                </View>
                <Text style={styles.formatTitle}>{choice.title}</Text>
                <Text style={styles.hint}>{choice.hint}</Text>
                <View style={[styles.radio, on && styles.radioOn]}>
                  {on && <Feather name="check" size={13} color={theme.colors.surface} />}
                </View>
              </ScaleButton>
            );
          })}
        </View>
        <Text style={styles.note}>Built on your phone. Nothing is uploaded.</Text>
      </ReanimatedAnimated.ScrollView>
      <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
        <PrimaryButton
          title={format === 'pdf' ? 'Create PDF' : 'Create Excel file'}
          loading={busy}
          disabled={busy || empty || preview.count === 0}
          onPress={() => void create()}
        />
        {empty && <Text style={styles.foot}>There are no entries to export yet.</Text>}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    scroll: { flex: 1 },
    content: { paddingHorizontal: SCREEN.gutter, gap: 8 },
    card: {
      padding: 14,
      gap: 8,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    label: { ...SECTION_TITLE, marginTop: 4 },
    formats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    fullWidth: { flexBasis: '100%' },
    format: {
      flex: 1,
      minHeight: 82,
      padding: 10,
      gap: 2,
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.surface,
      // The same edge chosen or not, so picking a type never moves the content.
      borderWidth: 1.5,
      borderColor: theme.colors.borderSoft,
      ...theme.shadow.card,
    },
    formatSelected: { borderColor: homeInk.link, backgroundColor: theme.colors.primaryTint },
    formatIcon: {
      width: 34,
      height: 34,
      borderRadius: theme.radius.md,
      marginBottom: 4,
      alignItems: 'center',
      justifyContent: 'center',
    },
    formatTitle: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.textPrimary },
    radio: {
      position: 'absolute',
      top: 12,
      right: 12,
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 1.5,
      borderColor: theme.colors.inkOff,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioOn: { backgroundColor: homeInk.link, borderColor: homeInk.link },
    note: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
    },
    strip: { gap: 6, paddingVertical: 2 },
    stripChip: {
      minHeight: 44,
      paddingHorizontal: 13,
      justifyContent: 'center',
      borderRadius: theme.radius.pill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
    },
    backToRange: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 13 },
    // Only the picked month is tinted, like every other chip.
    stripChipOn: { backgroundColor: theme.colors.home.selected, borderColor: theme.colors.home.selected },
    stripText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.home.secondaryText },
    stripTextOn: { color: theme.colors.textPrimary },
    askedEmpty: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: homeInk.secondary,
      textAlign: 'center',
    },
    facts: {
      flexDirection: 'row',
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: homeInk.divider,
    },
    fact: { flex: 1, minWidth: 0, alignItems: 'center' },
    // Large text: one under the other, so a whole amount fits on its line.
    factsStacked: { flexDirection: 'column', gap: 8 },
    factStacked: { flex: 0 },
    factDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: homeInk.divider },
    factLabel: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    factValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    footer: {
      padding: 16,
      paddingTop: 8,
      gap: 8,
      backgroundColor: theme.colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
    },
    stepper: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    step: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.surface,
    },
    stepOff: { opacity: theme.opacity.limit },
    period: {
      flex: 1,
      textAlign: 'center',
      fontFamily: theme.font.roundedBold,
      fontSize: 22,
      color: homeInk.text,
    },
    hint: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textMuted },
    foot: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textMuted,
      textAlign: 'center',
      paddingHorizontal: 8,
    },
  })
);
