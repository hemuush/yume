import { memo, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { ActionSheet } from '@/components/ActionSheet';
import { LoadingRows } from '@/components/ListSkeleton';
import { SheetLink } from '@/components/SheetActions';
import { theme } from '@/constants/theme';
import { dayMonthYear } from '@/lib/dateLabels';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import type { PersonLedgerEntry } from '@/types';
import { styles } from './people.styles';

/** Rows drawn at a time, so the history of someone you settle with every day opens at once. */
const PAGE = 50;

/**
 * What each entry was, by id: its note, or a word for it. Money out is "Lent", or "Paid back" while you owed them;
 * the other way it is "Repaid" while they owed you, or "Borrowed". `ledger` is newest first, so it is read backwards.
 */
export function entryLabels(ledger: PersonLedgerEntry[]): Map<string, string> {
  const labels = new Map<string, string>();
  const balance = new Map<string | undefined, number>();
  for (let i = ledger.length - 1; i >= 0; i--) {
    const entry = ledger[i];
    const code = entry.currency ?? undefined;
    const before = balance.get(code) ?? 0;
    const word =
      entry.amountMinor >= 0 ? (before < 0 ? 'Paid back' : 'Lent') : before > 0 ? 'Repaid' : 'Borrowed';
    labels.set(entry.id, entry.note || word);
    balance.set(code, before + entry.amountMinor);
  }
  return labels;
}

/** One line of a person's history: what, when, how much, and a ⋯ button for its menu. */
const HistoryRow = memo(function HistoryRow({
  entry,
  label,
  amountMinor,
  saving,
  onMenu,
}: {
  entry: PersonLedgerEntry;
  label: string;
  /** The amount as shown (rounded so the list adds up to the balance), unsigned. */
  amountMinor: number;
  saving: boolean;
  onMenu: (entry: PersonLedgerEntry) => void;
}) {
  const amount = `${entry.amountMinor >= 0 ? '+' : '−'}${formatMoney(Math.abs(amountMinor), entry.currency)}`;
  return (
    <Pressable
      style={withPressed(styles.row)}
      onPress={() => onMenu(entry)}
      onLongPress={() => onMenu(entry)}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${amount}, ${dayMonthYear(entry.date)}`}
      accessibilityHint="Opens entry actions"
      disabled={saving}
    >
      <View
        style={[
          styles.historyIcon,
          { backgroundColor: entry.amountMinor >= 0 ? theme.colors.incomeTint : theme.colors.expenseTint },
        ]}
      >
        <Feather
          name={entry.amountMinor >= 0 ? 'arrow-up' : 'arrow-down'}
          size={13}
          color={entry.amountMinor >= 0 ? theme.colors.income : theme.colors.expense}
        />
      </View>
      <View style={styles.detailCopy}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowSub}>{dayMonthYear(entry.date)}</Text>
      </View>
      <Text
        style={[
          styles.rowValue,
          { color: entry.amountMinor >= 0 ? theme.colors.incomeText : theme.colors.expenseText },
        ]}
      >
        {amount}
      </Text>
      <Pressable
        onPress={(event) => {
          event?.stopPropagation();
          onMenu(entry);
        }}
        hitSlop={10}
        disabled={saving}
        style={withPressed(styles.moreBtn)}
        accessibilityRole="button"
        accessibilityLabel={`More for the ${dayMonthYear(entry.date)} entry`}
      >
        <Feather name="more-horizontal" size={15} color={theme.colors.textSecondary} />
      </Pressable>
    </Pressable>
  );
});

/**
 * A person's history tab: each entry, and the ⋯ menu that edits or deletes one. The menu's own state lives here, so opening it
 * draws the menu, not the whole sheet.
 */
export const PersonHistory = memo(function PersonHistory({
  ledger,
  amounts,
  loaded,
  loadError,
  saving,
  onEdit,
  onDelete,
}: {
  ledger: PersonLedgerEntry[];
  /** Each entry's amount as shown, in the order of `ledger`. */
  amounts: number[];
  /** The person's details have arrived. */
  loaded: boolean;
  loadError: string | null;
  saving: boolean;
  onEdit: (entry: PersonLedgerEntry) => void;
  onDelete: (entry: PersonLedgerEntry) => void;
}) {
  // The entry whose ⋯ menu is open.
  const [menuEntry, setMenuEntry] = useState<PersonLedgerEntry | null>(null);
  const [shown, setShown] = useState(PAGE);
  const labels = useMemo(() => entryLabels(ledger), [ledger]);
  return (
    <>
      {!loaded ? (
        loadError ? (
          <Text style={styles.emptyText}>History unavailable. Tap Retry above.</Text>
        ) : (
          <LoadingRows label="Loading history" />
        )
      ) : ledger.length === 0 ? (
        <Text style={styles.emptyText}>No entries yet.</Text>
      ) : (
        ledger
          .slice(0, shown)
          .map((entry, i) => (
            <HistoryRow
              key={entry.id}
              label={labels.get(entry.id)!}
              entry={entry}
              amountMinor={amounts[i]}
              saving={saving}
              onMenu={setMenuEntry}
            />
          ))
      )}
      {loaded && ledger.length > shown && (
        <SheetLink
          label={`Show ${Math.min(PAGE, ledger.length - shown)} more`}
          danger={false}
          onPress={() => setShown((n) => n + PAGE)}
        />
      )}
      <ActionSheet
        visible={!!menuEntry}
        onClose={() => setMenuEntry(null)}
        title={menuEntry ? `${labels.get(menuEntry.id)} · ${dayMonthYear(menuEntry.date)}` : undefined}
        items={
          menuEntry
            ? [
                {
                  key: 'edit',
                  label: 'Edit entry',
                  icon: 'edit-2',
                  onPress: () => onEdit(menuEntry),
                },
                {
                  key: 'delete',
                  label: 'Delete entry',
                  icon: 'trash-2',
                  destructive: true,
                  onPress: () => onDelete(menuEntry),
                },
              ]
            : []
        }
      />
    </>
  );
});
