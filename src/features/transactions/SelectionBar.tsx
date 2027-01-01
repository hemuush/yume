import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { showAlert } from '@/components/AppDialog';
import { CategoryPicker } from '@/components/CategoryPicker';
import { Chip } from '@/components/Chip';
import { FormError } from '@/components/FormError';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SCREEN } from '@/components/screenStyles';
import { SheetTabs } from '@/components/SheetTabs';
import { Text } from '@/components/Text';
import { useUndoToast } from '@/components/UndoToast';
import { modalFooterStyles as f, theme } from '@/constants/theme';
import {
  deleteEntries,
  moveEntriesToAccount,
  moveEntriesToCategory,
  undoBulkChange,
  type BulkResult,
} from '@/db/bulkEntries';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { spendableAccountsOf } from '@/lib/account';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { plural } from '@/lib/plural';
import { themedStyles } from '@/theme/themedStyles';
import type { Account, Category, CategoryKind, Transaction } from '@/types';
import { bulkMessage, skippedText } from './bulkMessages';

/** How tall the bar stands over the list, which scrolls clear of it: at least this, more once large text wraps it. */
export const SELECTION_BAR_SPACE = 64;

/**
 * While selecting in Activity: how many entries are ticked, and what to do with them. Category and Account open a sheet
 * to pick from; Delete asks first. One Undo takes the whole change back.
 */
export function SelectionBar({
  selected,
  allTicked,
  onToggleAll,
  onDone,
  accounts,
  categories,
  bottom,
  onHeight,
}: {
  selected: Transaction[];
  allTicked: boolean;
  onToggleAll: () => void;
  /** Leaves selecting. */
  onDone: () => void;
  accounts: Account[];
  categories: Category[];
  bottom: number;
  /** The room the list has to leave for it. */
  onHeight?: (height: number) => void;
}) {
  const { show: showUndo } = useUndoToast();
  const [sheet, setSheet] = useState<'category' | 'account' | null>(null);
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [target, setTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = selected.map((tx) => tx.id);
  const none = ids.length === 0;
  // An entry can't change currency, so an account that could take none of the ticked ones isn't offered.
  const currencies = new Set(
    selected
      .filter((tx) => tx.type !== 'transfer')
      .flatMap((tx) => accounts.find((a) => a.id === tx.accountId)?.currency ?? [])
  );
  const payFrom = spendableAccountsOf(accounts.filter((a) => !a.archived)).filter(
    (a) => currencies.size === 0 || currencies.has(a.currency)
  );
  const isIncome = (tx: Transaction) => tx.type === 'income' && !tx.isRefund;
  const hasIncome = selected.some(isIncome);
  const hasSpending = selected.some((tx) => tx.type !== 'transfer' && !isIncome(tx));

  const open = (which: 'category' | 'account') => {
    haptics.tap();
    setTarget(null);
    setError(null);
    setKind(hasIncome && !hasSpending ? 'income' : 'expense');
    setSheet(which);
  };

  const run = useSaveOnce(
    async (change: () => Promise<BulkResult>, done: (what: string) => string, fail: (m: string) => void) => {
      setBusy(true);
      try {
        const result = await change();
        setSheet(null);
        if (result.changed === 0) {
          showAlert('Nothing changed', skippedText(result.skipped) || 'They are already there.');
          return;
        }
        haptics.confirm();
        onDone();
        emitTransactionsChanged();
        showUndo(bulkMessage(result, done), () => undoBulkChange(result.undo));
      } catch (e) {
        fail(errorMessage(e));
      } finally {
        setBusy(false);
      }
    }
  );

  const confirmDelete = () =>
    showAlert(
      `Delete ${plural(ids.length, 'entry', 'entries')}?`,
      'They move to Recently deleted for 30 days. Entries tied to a loan, a person or a tracked refund are left as they are.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            void run(
              () => deleteEntries(ids),
              (what) => `Deleted ${what}`,
              (message) => showAlert('Couldn’t delete', message)
            ),
        },
      ]
    );

  const move = () => {
    if (!target) return;
    const name = (sheet === 'account' ? accounts : categories).find((x) => x.id === target)?.name ?? '';
    void run(
      () => (sheet === 'account' ? moveEntriesToAccount(ids, target) : moveEntriesToCategory(ids, target)),
      (what) => `Moved ${what} to ${name}`,
      setError
    );
  };

  const action = (icon: 'tag' | 'credit-card' | 'trash-2', label: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      disabled={none || busy}
      hitSlop={{ top: 6, bottom: 6 }}
      style={withPressed([styles.action, (none || busy) && styles.off])}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${plural(ids.length, 'entry', 'entries')}`}
      accessibilityState={{ disabled: none || busy }}
    >
      <Feather
        name={icon}
        size={18}
        color={icon === 'trash-2' ? theme.colors.expenseText : theme.colors.link}
      />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );

  return (
    <>
      <View
        style={[styles.bar, { bottom }]}
        onLayout={(event) =>
          onHeight?.(Math.max(SELECTION_BAR_SPACE, Math.round(event.nativeEvent.layout.height) + 12))
        }
      >
        <Pressable
          onPress={() => {
            haptics.tap();
            onToggleAll();
          }}
          style={withPressed(styles.count)}
          accessibilityRole="button"
          accessibilityLabel={`${ids.length} selected. ${allTicked ? 'Clear all' : 'Select all on the list'}`}
        >
          <Text style={styles.countText}>{ids.length} selected</Text>
          <Text style={styles.allText}>{allTicked ? 'Clear' : 'Select all'}</Text>
        </Pressable>
        {action('tag', 'Category', () => open('category'))}
        {action('credit-card', 'Account', () => open('account'))}
        {action('trash-2', 'Delete', confirmDelete)}
      </View>
      {sheet && (
        <ModalSheet
          visible
          title={sheet === 'account' ? 'Move to account' : 'Move to category'}
          subtitle={plural(ids.length, 'entry', 'entries')}
          dismissible={!busy}
          onClose={() => setSheet(null)}
          footer={
            <View style={f.footerCol}>
              <FormError message={error} />
              <PrimaryButton
                title={busy ? 'Moving…' : 'Move'}
                loading={busy}
                disabled={busy || !target}
                onPress={move}
              />
            </View>
          }
        >
          {sheet === 'account' ? (
            <>
              <View style={styles.chips}>
                {payFrom.map((a) => (
                  <Chip key={a.id} label={a.name} active={target === a.id} onPress={() => setTarget(a.id)} />
                ))}
              </View>
              <Text style={styles.hint}>
                {payFrom.length === 0
                  ? 'No account can take them. Add one in You first.'
                  : 'Transfers and entries in another currency stay where they are.'}
              </Text>
            </>
          ) : (
            <>
              {hasIncome && hasSpending && (
                <SheetTabs<CategoryKind>
                  options={[
                    { label: 'Spending', value: 'expense' },
                    { label: 'Income', value: 'income' },
                  ]}
                  value={kind}
                  onChange={(next) => {
                    setKind(next);
                    setTarget(null);
                  }}
                />
              )}
              <CategoryPicker
                key={kind}
                categories={categories.filter((c) => c.kind === kind && !c.archived)}
                selectedId={target}
                onSelect={setTarget}
                searchable
              />
            </>
          )}
        </ModalSheet>
      )}
    </>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // Laid over the list like the tab bar under it: white, with its soft shade.
    bar: {
      position: 'absolute',
      left: SCREEN.gutter,
      right: SCREEN.gutter,
      minHeight: 60,
      borderRadius: theme.radius.xl2,
      borderWidth: 1,
      borderColor: theme.colors.floatEdge,
      boxShadow: theme.colors.floatShade,
      paddingLeft: 16,
      paddingRight: 8,
      paddingVertical: 6,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: 4,
      backgroundColor: theme.colors.surface,
    },
    count: { flexGrow: 1, minHeight: 44, justifyContent: 'center' },
    countText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
    allText: { fontFamily: theme.font.bodyBold, fontSize: 13, lineHeight: 19, color: theme.colors.link },
    action: { minHeight: 46, minWidth: 62, alignItems: 'center', justifyContent: 'center', gap: 4 },
    actionText: { fontFamily: theme.font.bodyMedium, fontSize: 11, color: theme.colors.textPrimary },
    off: { opacity: theme.opacity.disabled },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    hint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textMuted,
      marginTop: 10,
    },
  })
);
