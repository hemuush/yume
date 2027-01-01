import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { LoadingRows } from '@/components/ListSkeleton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { tile } from '@/components/screenStyles';
import { listGoalActivity, type GoalActivity } from '@/db/goalHistory';
import { usePrivacy } from '@/theme/PrivacyContext';
import { theme } from '@/constants/theme';
import { SECTION_TITLE } from '@/constants/textStyles';
import { formatMaskableMoney, formatMoney } from '@/lib/money';
import { toLocalIsoDate } from '@/lib/date';
import { dayMonthYear } from '@/lib/dateLabels';
import { themedStyles } from '@/theme/themedStyles';

export function GoalHistory({ goalId, refreshToken }: { goalId: string; refreshToken?: object }) {
  const { hideAmounts } = usePrivacy();
  const [rows, setRows] = useState<GoalActivity[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [more, setMore] = useState(true);
  const generation = useRef(0);
  const loading = useRef(false);
  useEffect(() => {
    const id = ++generation.current;
    loading.current = true;
    setBusy(true);
    setError(false);
    setRows([]);
    listGoalActivity(goalId)
      .then((items) => {
        if (generation.current === id) {
          setRows(items);
          setMore(items.length === 20);
        }
      })
      .catch(() => {
        if (generation.current === id) setError(true);
      })
      .finally(() => {
        if (generation.current === id) {
          loading.current = false;
          setBusy(false);
        }
      });
    return () => {
      generation.current = id + 1;
      loading.current = false;
    };
  }, [goalId, refreshToken]);
  const loadMore = async () => {
    if (loading.current) return;
    loading.current = true;
    setBusy(true);
    setError(false);
    const id = generation.current;
    try {
      const items = await listGoalActivity(goalId, rows.at(-1)?.sequence);
      if (id === generation.current) {
        setRows((old) => [...old, ...items]);
        setMore(items.length === 20);
      }
    } catch {
      if (id === generation.current) setError(true);
    } finally {
      if (id === generation.current) {
        loading.current = false;
        setBusy(false);
      }
    }
  };
  return (
    <View style={styles.wrap}>
      <Text accessibilityRole="header" style={styles.title}>
        Progress history
      </Text>
      {rows.length > 0 && (
        <View style={styles.list}>
          {rows.map((row, index) => (
            <View key={row.id} style={[styles.row, index > 0 && styles.divider]}>
              <View style={styles.copy}>
                <Text style={styles.label}>
                  {row.kind === 'reservation'
                    ? row.amount_minor > 0
                      ? 'Reserved'
                      : 'Released'
                    : row.amount_minor > 0
                      ? 'Added'
                      : 'Withdrawn'}
                </Text>
                <Text style={styles.hint}>
                  {dayMonthYear(
                    toLocalIsoDate(
                      new Date(
                        row.created_at.includes('T') ? row.created_at : row.created_at.replace(' ', 'T') + 'Z'
                      )
                    )
                  )}
                </Text>
              </View>
              <View style={styles.amounts}>
                <Text style={[styles.amount, !hideAmounts && row.amount_minor > 0 && styles.added]}>
                  {hideAmounts
                    ? formatMaskableMoney(0, { currency: row.currency, masked: true })
                    : `${row.amount_minor > 0 ? '+' : '−'}${formatMoney(Math.abs(row.amount_minor), row.currency)}`}
                </Text>
                <Text style={styles.hint}>
                  {hideAmounts
                    ? 'Balance hidden'
                    : `${formatMoney(row.balance_after_minor, row.currency)} after`}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
      {!busy && !error && rows.length === 0 && <Text style={styles.hint}>No changes yet.</Text>}
      {busy && <LoadingRows label="Loading history" rows={rows.length > 0 ? 1 : 3} />}
      {(error || (more && rows.length > 0)) && (
        <PrimaryButton
          compact
          variant="secondary"
          title={error ? 'Retry history' : 'Load older changes'}
          disabled={busy}
          onPress={() => void loadMore()}
        />
      )}
    </View>
  );
}
const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { rowGap: 10, paddingTop: 12 },
    title: SECTION_TITLE,
    list: tile(),
    hint: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    label: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    row: {
      flexDirection: 'row',
      gap: 12,
      paddingVertical: theme.space.row,
    },
    divider: { borderTopWidth: 1, borderTopColor: theme.colors.divider },
    copy: { flex: 1, minWidth: 0, gap: 1 },
    amounts: { alignItems: 'flex-end', gap: 1, flexShrink: 1 },
    added: { color: theme.colors.incomeText },
    amount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
  })
);
