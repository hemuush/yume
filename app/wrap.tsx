import { useEffect, useState } from 'react';
import { View, ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { theme } from '@/constants/theme';
import { markWrapSeen } from '@/db/settings';
import { errorMessage } from '@/lib/errorMessage';
import { loadMonthWrap, loadWeekWrap, Wrap, wrapRange } from '@/features/wrap/wrapData';
import { WrapPlayer } from '@/features/wrap/WrapPlayer';
import { HomeWallpaper } from '@/features/home/HomeWallpaper';
import { themedStyles } from '@/theme/themedStyles';
import { CalendarSheet } from '@/components/CalendarSheet';
import { SegmentedControl } from '@/components/SegmentedControl';
import { lastCompletedWrap, resolveWrapPeriod, wrapDateLabel, type WrapPeriod } from '@/lib/wrapPeriods';
import { withPressed } from '@/lib/pressed';
import { usePrivacy } from '@/theme/PrivacyContext';
import { toLocalIsoDate } from '@/lib/date';

const PERIOD_OPTIONS: { label: string; value: WrapPeriod }[] = [
  { label: 'Week', value: 'week' },
  { label: 'Month', value: 'month' },
];

/**
 * `/wrap?period=month|week&date=YYYY-MM-DD` opens the completed period containing the given date.
 * Without a date it opens the latest completed period of that kind.
 */
export default function WrapScreen() {
  const { period, date } = useLocalSearchParams<{ period?: string; date?: string }>();
  return (
    <SelectedWrap key={`${period}:${date}`} initialKind={period === 'week' ? 'week' : 'month'} date={date} />
  );
}

function SelectedWrap({ initialKind, date }: { initialKind: WrapPeriod; date?: string }) {
  const [today, setToday] = useState(() => new Date());
  const [kind, setKind] = useState<WrapPeriod>(initialKind);
  const [anchor, setAnchor] = useState(() => resolveWrapPeriod(initialKind, date, today).start);
  const [pickerKind, setPickerKind] = useState<WrapPeriod | null>(null);
  const [retry, setRetry] = useState(0);
  const { hideAmounts } = usePrivacy();
  const range = resolveWrapPeriod(kind, anchor, today);
  const dateLabel = wrapDateLabel(range);
  const requestKey = `${kind}:${range.start}:${hideAmounts}:${retry}`;
  const [result, setResult] = useState<{ key: string; wrap?: Wrap | null; error?: string }>();
  const wrap = result?.key === requestKey ? result.wrap : undefined;
  const error = result?.key === requestKey ? result.error : undefined;

  useEffect(() => {
    let alive = true;
    (kind === 'week' ? loadWeekWrap(today, anchor, hideAmounts) : loadMonthWrap(today, anchor, hideAmounts))
      .then((w) => {
        if (alive) setResult({ key: requestKey, wrap: w });
      })
      .catch((e) => {
        if (alive) setResult({ key: requestKey, error: errorMessage(e) });
      });
    return () => {
      alive = false;
    };
  }, [anchor, hideAmounts, kind, requestKey, today]);

  useEffect(() => {
    if (wrap) markWrapSeen(wrap.key).catch(() => {});
  }, [wrap]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const openReport = () => {
    if (!wrap) return;
    const range = wrapRange(wrap);
    router.navigate(`/reports?from=${range.start}&to=${range.end}`);
  };
  const openDay = (date: string) => router.navigate(`/reports?from=${date}&to=${date}`);
  const periodControl = (
    <Pressable
      style={withPressed(styles.dateButton)}
      onPress={() => {
        const now = new Date();
        if (toLocalIsoDate(now) !== toLocalIsoDate(today)) setToday(now);
        setPickerKind(kind);
      }}
      accessibilityRole="button"
      accessibilityLabel={`Change Wrap period, ${dateLabel}`}
    >
      <Feather name="calendar" size={16} color={theme.colors.link} />
      <Text style={styles.dateText}>{dateLabel}</Text>
      <Feather name="chevron-down" size={16} color={theme.colors.link} />
    </Pressable>
  );

  return (
    <>
      {wrap ? (
        <WrapPlayer
          key={`${wrap.period}:${wrap.key}`}
          wrap={wrap}
          onClose={close}
          onOpenReport={openReport}
          onOpenDay={openDay}
          periodControl={periodControl}
          periodPickerOpen={pickerKind !== null}
        />
      ) : (
        <View style={styles.center}>
          <HomeWallpaper />
          {periodControl}
          {error || wrap === null ? (
            <>
              <Text style={styles.title}>{error ? 'Couldn’t make your Wrap' : 'Nothing to wrap yet'}</Text>
              <Text style={styles.detail}>{error ?? 'Nothing went out in that period.'}</Text>
              {error && (
                <PrimaryButton
                  title="Try again"
                  onPress={() => setRetry((value) => value + 1)}
                  style={styles.button}
                />
              )}
              <PrimaryButton title="Close" variant="secondary" onPress={close} style={styles.button} />
            </>
          ) : (
            <ActivityIndicator color={theme.colors.ink} />
          )}
        </View>
      )}
      <CalendarSheet
        visible={pickerKind !== null}
        title={pickerKind === 'week' ? 'Pick a day in a completed week' : 'Pick a completed month'}
        value={pickerKind && pickerKind !== kind ? lastCompletedWrap(pickerKind, today).start : range.start}
        maxDate={lastCompletedWrap(pickerKind ?? kind, today).end}
        monthOnly={(pickerKind ?? kind) === 'month'}
        onClose={() => setPickerKind(null)}
        onPick={(value) => {
          if (!pickerKind) return;
          setKind(pickerKind);
          setAnchor(resolveWrapPeriod(pickerKind, value, today).start);
        }}
        headerContent={
          <SegmentedControl options={PERIOD_OPTIONS} value={pickerKind ?? kind} onChange={setPickerKind} />
        }
      />
    </>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    center: {
      flex: 1,
      backgroundColor: theme.colors.background,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 32,
      gap: 12,
    },
    title: {
      fontFamily: theme.font.roundedBold,
      fontSize: 22,
      color: theme.colors.textPrimary,
      textAlign: 'center',
    },
    detail: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: 6,
    },
    button: { marginTop: 20, alignSelf: 'stretch' },
    dateButton: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      backgroundColor: theme.colors.surface,
      borderColor: theme.colors.borderSoft,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 16,
    },
    dateText: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 14,
      color: theme.colors.textPrimary,
    },
  })
);
