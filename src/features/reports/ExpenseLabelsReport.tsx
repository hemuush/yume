import { useEffect, useState } from 'react';
import { View, Pressable, Keyboard, StyleSheet } from 'react-native';
import { ModalSheet } from '@/components/ModalSheet';
import { Text } from '@/components/Text';
import { SearchBox } from '@/components/SearchBox';
import { withPressed } from '@/lib/pressed';
import { Amount } from '@/components/Amount';
import { PrimaryButton } from '@/components/PrimaryButton';
import { expenseLabelTotals } from '@/db/expenseLabels';
import { usePrivacy } from '@/theme/PrivacyContext';
import { theme } from '@/constants/theme';
import { DateRange } from '@/types';
import { dayMonthYear } from '@/lib/dateLabels';
import { themedStyles } from '@/theme/themedStyles';

export function ExpenseLabelsReport({
  visible,
  range,
  onClose,
}: {
  visible: boolean;
  range: DateRange;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof expenseLabelTotals>>>([]);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(8);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  const { hideAmounts } = usePrivacy();
  useEffect(() => {
    if (!visible) return;
    let live = true;
    setStatus('loading');
    setRows([]);
    setLimit(8);
    setQuery('');
    void expenseLabelTotals(range.start, range.end, hideAmounts).then(
      (data) => {
        if (live) {
          setRows(data);
          setStatus('ready');
        }
      },
      () => {
        if (live) setStatus('error');
      }
    );
    return () => {
      live = false;
    };
  }, [visible, range.start, range.end, hideAmounts, retry]);
  const matching = rows.filter((row) =>
    (row.label || 'No label').toLowerCase().includes(query.trim().toLowerCase())
  );
  const close = () => {
    Keyboard.dismiss();
    onClose();
  };
  return (
    <ModalSheet
      visible={visible}
      onClose={close}
      title="Expense labels"
      subtitle={`${dayMonthYear(range.start)} – ${dayMonthYear(range.end)}`}
      scrollable
    >
      <View style={s.summary}>
        <Text style={s.kicker}>Net spending</Text>
        {status === 'ready' ? (
          <Amount minor={rows.reduce((total, row) => total + row.totalMinor, 0)} style={s.total} />
        ) : (
          <Text style={s.status} accessibilityLiveRegion="polite">
            {status === 'loading' ? 'Loading spending…' : 'Spending couldn’t load'}
          </Text>
        )}
        <Text style={s.sub}>After refunds · includes unlabelled expenses</Text>
      </View>
      <SearchBox
        label="Search report labels"
        placeholder="Find a label"
        value={query}
        onChangeText={(text) => {
          setQuery(text);
          setLimit(8);
        }}
        onSubmit={() => Keyboard.dismiss()}
        editable={status === 'ready'}
      />
      {status === 'error' && (
        <View style={{ marginTop: 16 }}>
          <PrimaryButton
            compact
            variant="secondary"
            title="Retry labels"
            onPress={() => setRetry((value) => value + 1)}
          />
        </View>
      )}
      {status === 'ready' && matching.length === 0 && (
        <Text style={s.empty}>
          {query.trim() ? 'No matching expense labels. Try another search.' : 'No spending in this period.'}
        </Text>
      )}
      {status === 'ready' && matching.length > 0 && (
        <Text style={s.caption}>
          {query.trim()
            ? `${matching.length} matching ${matching.length === 1 ? 'label' : 'labels'}`
            : 'By label'}
        </Text>
      )}
      {matching.slice(0, limit).map((row) => (
        <View key={row.label} style={s.row}>
          <View style={s.names}>
            <Text style={s.name}>{row.label || 'No label'}</Text>
            <Text style={s.sub}>
              {row.count === 0
                ? 'Refunds only'
                : `${row.count} ${row.count === 1 ? 'expense entry' : 'expense entries'}`}
            </Text>
          </View>
          <Amount minor={row.totalMinor} style={s.amount} />
        </View>
      ))}
      {matching.length > limit && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            Keyboard.dismiss();
            setLimit((value) => value + 20);
          }}
          style={withPressed({ minHeight: 44, justifyContent: 'center' })}
        >
          <Text style={s.link}>Show more labels</Text>
        </Pressable>
      )}
    </ModalSheet>
  );
}
const s = themedStyles(() =>
  StyleSheet.create({
    summary: { gap: 6, marginBottom: 16, minHeight: 88 },
    status: {
      fontFamily: theme.font.body,
      fontSize: 17,
      color: theme.colors.textSecondary,
      paddingVertical: 4,
    },
    kicker: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textSecondary },
    total: {
      fontFamily: theme.font.bodyBold,
      fontSize: 22,
      letterSpacing: -0.4,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    sub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted },
    empty: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
      paddingVertical: 16,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 48,
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.divider,
    },
    names: { flex: 1, minWidth: 0, gap: 2 },
    name: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    amount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    link: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    caption: {
      fontFamily: theme.font.body,
      color: theme.colors.textMuted,
      fontSize: 12,
      marginTop: 16,
      marginBottom: 4,
    },
  })
);
