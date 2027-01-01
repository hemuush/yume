import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CategoryPicker } from '@/components/CategoryPicker';
import { Chip } from '@/components/Chip';
import { FormError } from '@/components/FormError';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { modalFooterStyles as f, theme } from '@/constants/theme';
import type { DeletedEntry, RestoreChoice } from '@/db/recentlyDeleted';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { spendableAccountsOf } from '@/lib/account';
import { errorMessage } from '@/lib/errorMessage';
import { GROUP_LABEL } from '@/features/shared/groupLabel';
import { themedStyles } from '@/theme/themedStyles';
import type { Account, Category } from '@/types';

/** Restores an entry whose account or category was deleted: pick what to file it under instead, and only that. */
export function RestoreElsewhereSheet({
  entry,
  accounts,
  categories,
  onClose,
  onRestore,
}: {
  entry: DeletedEntry;
  accounts: Account[];
  categories: Category[];
  onClose: () => void;
  /** Rejects with the reason when it can't go there. */
  onRestore: (choice: RestoreChoice) => Promise<void>;
}) {
  const { needs } = entry;
  const transfer = entry.type === 'transfer';
  const [choice, setChoice] = useState<RestoreChoice>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inUse = accounts.filter((a) => !a.archived);
  // One side of a transfer that is still there says which currency the other has to be in.
  const kept = accounts.find((a) => a.id === (needs.account ? entry.toAccountId : entry.accountId));
  const offered = transfer
    ? inUse.filter((a) => !kept || (needs.account && needs.toAccount) || a.currency === kept.currency)
    : spendableAccountsOf(inUse);
  // A refund is money in, but filed under a spending category.
  const kind = entry.type === 'income' && !entry.isRefund ? 'income' : 'expense';
  const missing =
    (needs.account && !choice.accountId) ||
    (needs.toAccount && !choice.toAccountId) ||
    (needs.category && !choice.categoryId);

  const restore = useSaveOnce(async () => {
    setError(null);
    setSaving(true);
    try {
      await onRestore(choice);
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  });

  const accountRow = (label: string, key: 'accountId' | 'toAccountId', other: string | undefined) => {
    const choices = offered.filter((a) => a.id !== other);
    return (
      <>
        <Text style={styles.label}>{label}</Text>
        {choices.length === 0 && (
          <Text style={styles.hint}>No account can take it. Add one in You, then come back.</Text>
        )}
        <View style={styles.chips}>
          {choices.map((a) => (
            <Chip
              key={a.id}
              label={a.name}
              active={choice[key] === a.id}
              onPress={() => setChoice((c) => ({ ...c, [key]: a.id }))}
            />
          ))}
        </View>
      </>
    );
  };

  return (
    <ModalSheet
      visible
      title="Restore entry"
      onClose={onClose}
      dismissible={!saving}
      footer={
        <View style={f.footerCol}>
          <FormError message={error} />
          <PrimaryButton
            title={saving ? 'Restoring…' : 'Restore'}
            loading={saving}
            disabled={saving || missing}
            onPress={restore}
          />
        </View>
      }
    >
      <Text style={styles.hint}>
        {entry.blockedReason}. Pick what to use instead; everything else about the entry stays the same.
      </Text>
      {needs.account &&
        accountRow(
          transfer ? 'From account' : 'Account',
          'accountId',
          needs.toAccount ? choice.toAccountId : (entry.toAccountId ?? undefined)
        )}
      {needs.toAccount &&
        accountRow('To account', 'toAccountId', needs.account ? choice.accountId : entry.accountId)}
      {needs.category && (
        <>
          <Text style={styles.label}>Category</Text>
          <CategoryPicker
            categories={categories.filter((c) => c.kind === kind && !c.archived)}
            selectedId={choice.categoryId ?? null}
            onSelect={(categoryId) => setChoice((c) => ({ ...c, categoryId }))}
            searchable
          />
        </>
      )}
    </ModalSheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    label: GROUP_LABEL,
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: theme.space.group },
    hint: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
      marginBottom: 12,
    },
  })
);
