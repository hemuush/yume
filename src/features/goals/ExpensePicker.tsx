import { View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { screenStyles as h } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { FormError } from '@/components/FormError';
import { LoadingRows } from '@/components/ListSkeleton';
import { formatMoneyExact as money } from '@/lib/money';
import { wishStyles as s } from './wish.styles';
import { useState, useEffect } from 'react';
import { dayMonthYear } from '@/lib/dateLabels';
import { ScaleButton } from '@/components/ScaleButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { EXPENSE_PAGE_SIZE, type ExpenseCursor, purchaseMatches, type PurchaseMatch } from '@/db/wishlist';
import { errorMessage } from '@/lib/errorMessage';

/** The expenses a wish can be linked to, newest first and a page at a time, as rows with the picked one ticked. */
export function ExpensePicker({
  selected,
  onPick,
}: {
  selected?: PurchaseMatch;
  onPick: (m: PurchaseMatch) => void;
}) {
  const [rows, setRows] = useState<(PurchaseMatch & ExpenseCursor)[]>([]);
  const [pages, setPages] = useState<ExpenseCursor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    purchaseMatches(pages[pages.length - 1])
      .then((list) => {
        if (live) setRows(list);
      })
      .catch((e) => {
        if (live) setError(errorMessage(e));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [pages, retry]);
  return (
    <>
      {pages.length > 0 && (
        <PrimaryButton
          compact
          variant="secondary"
          title="Newer expenses"
          onPress={() => setPages((p) => p.slice(0, -1))}
        />
      )}
      {!loading && !error && rows.length > 0 && (
        <View style={[h.card, h.cardInSheet]}>
          {rows.slice(0, EXPENSE_PAGE_SIZE).map((row, i) => (
            <ScaleButton
              key={row.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected?.id === row.id }}
              accessibilityLabel={`${row.label}, ${money(row.amount)}, ${dayMonthYear(row.date)}, ${row.account}`}
              onPress={() => onPick(row)}
              style={h.row}
            >
              {i > 0 && <View style={[h.rowRule, { left: 0 }]} />}
              <View style={h.mid}>
                <Text style={h.title}>{row.label}</Text>
                <Text style={h.sub}>
                  {dayMonthYear(row.date)} · {row.account}
                </Text>
              </View>
              <Text style={h.amount}>{money(row.amount)}</Text>
              <View style={s.tick}>
                {selected?.id === row.id && <Feather name="check" size={18} color={theme.colors.link} />}
              </View>
            </ScaleButton>
          ))}
        </View>
      )}
      {loading ? (
        <LoadingRows label="Loading expenses" />
      ) : error ? (
        <>
          <FormError message={error} />
          <PrimaryButton compact variant="secondary" title="Retry" onPress={() => setRetry((n) => n + 1)} />
        </>
      ) : !rows.length ? (
        <Text style={s.hint}>No expenses to link.</Text>
      ) : rows.length > EXPENSE_PAGE_SIZE ? (
        <PrimaryButton
          compact
          variant="secondary"
          title="Older expenses"
          onPress={() => {
            const { date, rowNumber } = rows[EXPENSE_PAGE_SIZE - 1];
            setPages([...pages, { date, rowNumber }]);
          }}
        />
      ) : null}
    </>
  );
}
