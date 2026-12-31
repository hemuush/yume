import { View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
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
      {!loading &&
        !error &&
        rows.slice(0, EXPENSE_PAGE_SIZE).map((row) => (
          <ScaleButton
            key={row.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected?.id === row.id }}
            onPress={() => onPick(row)}
            style={s.match}
          >
            <Text style={s.title}>
              {row.label} · {money(row.amount)}
            </Text>
            <Text style={s.meta}>
              {dayMonthYear(row.date)} · {row.account}
            </Text>
            {selected?.id === row.id && (
              <View style={s.matchTick}>
                <Feather name="check" size={18} color={theme.colors.ink} />
              </View>
            )}
          </ScaleButton>
        ))}
      {loading ? (
        <LoadingRows label="Loading expenses" />
      ) : error ? (
        <>
          <FormError message={error} />
          <PrimaryButton compact variant="secondary" title="Retry" onPress={() => setRetry((n) => n + 1)} />
        </>
      ) : !rows.length ? (
        <Text style={s.meta}>No expenses to link.</Text>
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
