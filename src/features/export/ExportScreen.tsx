import { ScaleButton } from '@/components/ScaleButton';
import { SwipeView } from '@/components/SwipeView';
import { useCallback, useMemo, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import ReanimatedAnimated from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SegmentedControl } from '@/components/SegmentedControl';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GAP, ROW_GLYPH } from '@/components/rowMetrics';
import { SCREEN, screenStyles as h, tile } from '@/components/screenStyles';
import { SkyHeader } from '@/components/SkyHeader';
import { HomeWallpaper } from '@/components/HomeWallpaper';
import { showAlert } from '@/components/AppDialog';
import { SECTION_TITLE, FIGURE, FIGURE_LABEL, FIGURE_SUB, SECTION_GAP } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { SoftLight } from '@/components/SoftLight';
import { useAccent } from '@/theme/AccentContext';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useAppLock } from '@/lib/AppLockContext';
import { authenticate } from '@/lib/appLock';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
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
      listEntryMonths(cur, hideAmounts, today),
      range ? readRangePreview(cur, range, hideAmounts) : null,
    ]);
    setMonths(list);
    if (inRange) setRangePreview(inRange);
    // Keep a still-valid choice across reloads; otherwise open on the latest month.
    setPeriod((old) =>
      old &&
      (old.kind === 'all' || (old.kind === 'range' ? inRange : previewFor(list, old, today))?.count !== 0)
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
          : previewFor(months, period, today),
    [months, period, rangePreview, today]
  );
  const askedEmpty =
    loaded && asked && (asked.kind === 'range' ? rangePreview : previewFor(months, asked, today)).count === 0;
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
        size={18}
        color={theme.colors.textSecondary}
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
        <View style={styles.card}>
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
          {kind === 'month' && recent.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.stripBox}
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
          {/* A sideways drag on the period steps it, like its arrows. */}
          <SwipeView
            testID="export-swipe"
            style={styles.stepper}
            onStep={(dir) => {
              const next = dir < 0 ? older : newer;
              if (next) pick(next);
            }}
            canStepForward={!!newer}
            canStepBack={!!older}
            off={!stepped || busy}
          >
            {stepped && stepper(-1, older)}
            <Text style={styles.period} accessibilityLiveRegion="polite">
              {title}
            </Text>
            {stepped && stepper(1, newer)}
          </SwipeView>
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
          <View style={styles.figureBlock}>
            <SoftLight />
            <Text style={styles.factLabel}>Entries</Text>
            <Text style={styles.factValue} numberOfLines={1} adjustsFontSizeToFit>
              {loaded && !empty ? preview.count.toLocaleString() : '—'}
            </Text>
            <Text style={styles.factSub}>
              Spent <Text>{loaded && !empty ? formatMoney(preview.spentMinor) : '—'}</Text>
            </Text>
          </View>
        </View>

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
                style={styles.format}
              >
                {choice.value === 'excel' && <View style={h.rowRule} />}
                <IconBadge>
                  <Feather name={choice.icon} size={ROW_GLYPH} color={badgeInk()} />
                </IconBadge>
                <View style={styles.formatText}>
                  <Text style={styles.formatTitle}>{choice.title}</Text>
                  <Text style={styles.hint}>{choice.hint}</Text>
                </View>
                {on && <Feather name="check" size={20} color={theme.colors.link} />}
              </ScaleButton>
            );
          })}
        </View>
        {format === 'excel' && hideAmounts && (
          <Text style={styles.note} accessibilityLiveRegion="polite">
            The Excel file shows savings and investment amounts, even while they are hidden here.
          </Text>
        )}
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
    card: { gap: 8 },
    // A heading keeps the room above it that every section has (the content's gap makes up the rest).
    label: { ...SECTION_TITLE, marginTop: SECTION_GAP.top - 8 },
    formats: tile(),
    format: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 56,
      paddingVertical: theme.space.row,
    },
    formatText: { flex: 1, minWidth: 0 },
    formatTitle: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    note: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
    },
    // Over the figure's soft light, which reaches up to it.
    stripBox: { zIndex: 1 },
    strip: { gap: 8, paddingVertical: 2 },
    stripChip: {
      minHeight: 44,
      paddingHorizontal: 14,
      justifyContent: 'center',
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surface,
    },
    backToRange: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 13 },
    // The picked month is filled with the sky, like every other chip.
    stripChipOn: { backgroundColor: theme.colors.picked },
    stripText: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.home.secondaryText },
    stripTextOn: { fontFamily: theme.font.bodyMedium, color: theme.colors.onPicked },
    askedEmpty: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: homeInk.secondary,
      textAlign: 'center',
    },
    figureBlock: { paddingVertical: 16 },
    factLabel: { ...FIGURE_LABEL },
    factSub: FIGURE_SUB,
    factValue: { ...FIGURE, marginTop: 4 },
    footer: {
      paddingHorizontal: SCREEN.gutter,
      paddingTop: 8,
      gap: 8,
      backgroundColor: theme.colors.background,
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
    },
    stepOff: { opacity: theme.opacity.limit },
    period: {
      flex: 1,
      ...SECTION_TITLE,
      textAlign: 'center',
    },
    hint: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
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
