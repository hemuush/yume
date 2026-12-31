import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Amount } from '@/components/Amount';
import { Text } from '@/components/Text';
import { getSplitParts } from '@/db/splits';
import { categorySentence, parentNameOf } from '@/lib/categoryLabel';
import { formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import type { Account, Category, Transaction } from '@/types';
import { styles } from './transactions.styles';

/** A split part's whole payment: every part and its amount, the one being looked at in bold. */
export function SplitPaymentCard({
  tx,
  accounts,
  categoriesById,
  sensitive,
}: {
  tx: Transaction;
  accounts: Account[];
  categoriesById: ReadonlyMap<string, Category>;
  /** Whether an entry's amount is one "hide amounts" covers. */
  sensitive: (entry: Transaction) => boolean;
}) {
  const { hideAmounts } = usePrivacy();
  const [parts, setParts] = useState<Transaction[]>([]);
  // Said, not hidden: without the card this part reads as the whole payment.
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setParts([]);
    setFailed(false);
    if (!tx.splitId) return;
    let alive = true;
    getSplitParts(tx.splitId)
      .then((found) => {
        if (alive) setParts(found);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [tx]);
  if (failed)
    return (
      <Text accessibilityRole="alert" style={styles.hintText}>
        This is part of a split. Couldn’t load the other parts. Reopen this entry to retry.
      </Text>
    );
  if (parts.length === 0) return null;
  const currencyOf = (entry: Transaction) => accounts.find((a) => a.id === entry.accountId)?.currency;
  const total = formatMaskableMoney(
    parts.reduce((sum, part) => sum + part.amountMinor, 0),
    { currency: currencyOf(tx), masked: hideAmounts && parts.some(sensitive), exact: true }
  );
  return (
    <View style={styles.splitCard}>
      <Text style={styles.splitCardTitle}>Part of a {total} split</Text>
      {parts.map((part) => {
        const category = part.categoryId ? categoriesById.get(part.categoryId) : undefined;
        const mine = part.id === tx.id && styles.splitPartMine;
        return (
          <View key={part.id} style={styles.splitPart}>
            <Text style={[styles.splitPartName, mine]}>
              {category
                ? categorySentence(category.name, parentNameOf(part.categoryId, categoriesById))
                : 'Uncategorised'}
            </Text>
            <Amount
              currency={currencyOf(part)}
              minor={part.amountMinor}
              exact
              sensitive={sensitive(part)}
              style={[styles.splitPartAmount, mine]}
            />
          </View>
        );
      })}
    </View>
  );
}
