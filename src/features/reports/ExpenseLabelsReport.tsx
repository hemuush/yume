import { useEffect, useState } from 'react';
import { View, Pressable, Keyboard, StyleSheet } from 'react-native';
import { ModalSheet } from '@/components/ModalSheet';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { SearchBox } from '@/components/SearchBox';
import { withPressed } from '@/lib/pressed';
import { Amount } from '@/components/Amount';
import { ErrorBanner } from '@/components/ErrorBanner';
import { expenseLabelTotals } from '@/db/expenseLabels';
import { usePrivacy } from '@/theme/PrivacyContext';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GAP, ROW_GLYPH } from '@/components/rowMetrics';
import { theme } from '@/constants/theme';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB, SECTION_TITLE } from '@/constants/textStyles';
import { DateRange } from '@/types';
import { dayMonthYear } from '@/lib/dateLabels';
import { styles as shared } from './reports.styles';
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
      {status === 'error' ? (
        <ErrorBanner
          placement="flush"
          title="Spending couldn’t load"
          onRetry={() => setRetry((value) => value + 1)}
        />
      ) : (
        <View style={s.summary}>
          <Text style={s.summaryLabel}>Net spending</Text>
          {status === 'ready' ? (
            <Amount
              minor={rows.reduce((total, row) => total + row.totalMinor, 0)}
              style={s.total}
              numberOfLines={1}
              adjustsFontSizeToFit
            />
          ) : (
            <Text style={s.status} accessibilityLiveRegion="polite">
              Loading spending…
            </Text>
          )}
          <Text style={s.after}>After refunds</Text>
        </View>
      )}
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
      {status === 'ready' && matching.length === 0 && (
        <Text style={s.empty}>{query.trim() ? 'No matching labels.' : 'No spending in this period.'}</Text>
      )}
      {status === 'ready' && matching.length > 0 && (
        <Text style={s.caption}>
          {query.trim()
            ? `${matching.length} matching ${matching.length === 1 ? 'label' : 'labels'}`
            : 'By label'}
        </Text>
      )}
      {status === 'ready' && matching.length > 0 && (
        <View style={shared.tile}>
          {matching.slice(0, limit).map((row, i) => (
            <View key={row.label} style={s.row}>
              {i > 0 && <View style={shared.rowRule} />}
              <IconBadge>
                <Feather name="tag" size={ROW_GLYPH} color={badgeInk()} />
              </IconBadge>
              <View style={s.names}>
                <Text style={s.name}>{row.label || 'No label'}</Text>
                <Text style={s.sub}>
                  {row.count === 0 ? 'Refunds only' : `${row.count} ${row.count === 1 ? 'entry' : 'entries'}`}
                </Text>
              </View>
              <Amount minor={row.totalMinor} style={s.amount} />
            </View>
          ))}
        </View>
      )}
      {matching.length > limit && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            Keyboard.dismiss();
            setLimit((value) => value + 20);
          }}
          style={withPressed(s.more)}
        >
          <Text style={s.moreText}>Show more</Text>
        </Pressable>
      )}
    </ModalSheet>
  );
}
const s = themedStyles(() =>
  StyleSheet.create({
    summary: { marginTop: 8, marginBottom: 16, minHeight: 92 },
    summaryLabel: { ...FIGURE_LABEL },
    total: { ...FIGURE, marginTop: 4 },
    after: FIGURE_SUB,
    empty: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textMuted,
      paddingVertical: 16,
    },
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 52,
      paddingVertical: theme.space.row,
    },
    names: { flexGrow: 1, flexShrink: 1, flexBasis: 120, minWidth: 100 },
    name: { fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    sub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    amount: {
      fontFamily: theme.font.bodyMedium,
      fontVariant: ['tabular-nums'],
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    more: { minHeight: 44, justifyContent: 'center' },
    moreText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    status: {
      fontFamily: theme.font.body,
      fontSize: 17,
      textAlign: 'center',
      color: theme.colors.textSecondary,
      paddingVertical: 4,
    },
    caption: { ...SECTION_TITLE, marginTop: 22, marginBottom: 10 },
  })
);
