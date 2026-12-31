import { memo } from 'react';
import { View } from 'react-native';
import { EmptyScene } from '@/components/EmptyScene';
import { SolidFade } from '@/components/SolidFade';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CategoryPicker } from '@/components/CategoryPicker';
import { styles } from '@/features/add/add.styles';
import { useHasChanged } from '@/hooks/useHasChanged';
import { FriendFields } from '@/features/add/AddFields';
import { TransferAccounts } from '@/features/add/components/TransferAccounts';
import { SplitCard } from '@/features/add/SplitCard';
import { AddBudgetCard } from '@/features/add/components/AddBudgetCard';
import type { AddEntryModel } from '@/features/add/types/addEntryModel';
import type { ReactElement } from 'react';

/** What this section of the Add page reads from the model; it is drawn again only when one of them changes. */
export const FIELDS_KEYS = [
  'type',
  'people',
  'friendAccounts',
  'personId',
  'setPersonId',
  'friendSign',
  'setFriendSign',
  'friendAccountId',
  'setFriendAccountId',
  'setAddPersonVisible',
  'pickableAccounts',
  'accounts',
  'setAddAccountVisible',
  'effectiveAccountId',
  'effectiveToAccountId',
  'pickAccount',
  'setToAccountId',
  'splitParts',
  'amountMinor',
  'filteredCategories',
  'formReady',
  'currentProblem',
  'currency',
  'openSplit',
  'editing',
  'setSplitParts',
  'setError',
  'categoryId',
  'setCategoryId',
  'setSearchFocused',
  'openAddCategory',
  'date',
  'refund',
  'rows',
] as const satisfies readonly (keyof AddEntryModel)[];

// The grid of every category is drawn again only when its own inputs change, not for each digit typed above it.
const Picker = memo(CategoryPicker);

type Props = { model: Pick<AddEntryModel, (typeof FIELDS_KEYS)[number]> };
export function AddEntryFields({ model }: Props): ReactElement {
  const {
    type,
    people,
    friendAccounts,
    personId,
    setPersonId,
    friendSign,
    setFriendSign,
    friendAccountId,
    setFriendAccountId,
    setAddPersonVisible,
    pickableAccounts,
    accounts,
    setAddAccountVisible,
    effectiveAccountId,
    effectiveToAccountId,
    pickAccount,
    setToAccountId,
    splitParts,
    amountMinor,
    filteredCategories,
    formReady,
    currentProblem,
    currency,
    openSplit,
    editing,
    setSplitParts,
    setError,
    categoryId,
    setCategoryId,
    setSearchFocused,
    openAddCategory,
    date,
    refund,
    rows,
  } = model;
  const switched = useHasChanged(type);
  // A transfer needs somewhere to go: with one account there is nothing to pick from.
  const needsSecondAccount = type === 'transfer' && accounts.length === 1;
  // The card counts only money in its own currency: a queued entry on another account's currency is not part of it.
  const queued = rows
    .filter((row) => row.kind === 'transaction')
    .filter((row) => accounts.find((a) => a.id === row.accountId)?.currency === currency);
  return (
    // Each entry type fades its fields in, so switching Expense, Income, Transfer or Friend is not a hard cut.
    <SolidFade key={type} play={switched}>
      {type === 'friend' ? (
        <View>
          <FriendFields
            people={people}
            accounts={friendAccounts}
            personId={personId}
            setPersonId={setPersonId}
            friendSign={friendSign}
            setFriendSign={setFriendSign}
            friendAccountId={friendAccountId}
            setFriendAccountId={setFriendAccountId}
            onAddPerson={() => setAddPersonVisible(true)}
          />
        </View>
      ) : (
        <>
          {pickableAccounts.length === 0 && (
            // Nothing to record this against yet (previously only a "Pick an account" error on Save):
            // opens the same Add Account form Profile uses, right here.
            <View style={styles.noAccountCard}>
              <EmptyScene scene="plan" />
              <Text style={styles.noAccountTitle}>
                {accounts.length === 0 ? 'Add your first account' : 'Add a spendable account'}
              </Text>
              <Text style={styles.noAccountText}>
                {accounts.length === 0
                  ? 'A bank, cash or wallet account.'
                  : 'Savings only take transfers. Add a bank, cash or wallet account.'}
              </Text>
              <PrimaryButton
                title="Add an account"
                onPress={() => setAddAccountVisible(true)}
                style={styles.noAccountBtn}
              />
            </View>
          )}

          {needsSecondAccount && (
            <View style={styles.noAccountCard}>
              <EmptyScene scene="plan" />
              <Text style={styles.noAccountTitle}>Add a second account</Text>
              <Text style={styles.noAccountText}>A transfer moves money between two of your accounts.</Text>
              <PrimaryButton
                title="Add an account"
                onPress={() => setAddAccountVisible(true)}
                style={styles.noAccountBtn}
              />
            </View>
          )}

          {type === 'transfer' && accounts.length < 2 ? null : type === 'transfer' ? (
            <TransferAccounts
              fromOptions={pickableAccounts}
              accounts={accounts}
              fromId={effectiveAccountId}
              toId={effectiveToAccountId}
              onPickFrom={pickAccount}
              onPickTo={setToAccountId}
            />
          ) : splitParts ? (
            <SplitCard
              parts={splitParts}
              totalMinor={amountMinor}
              categories={filteredCategories}
              currency={currency}
              onEdit={openSplit}
              onRemove={
                editing
                  ? undefined
                  : () => {
                      setSplitParts(null);
                      setError(null);
                    }
              }
            />
          ) : (
            <View style={styles.section}>
              <View style={styles.categorySection}>
                {formReady && currentProblem === 'Pick a category' && (
                  <Text style={[styles.formHint, styles.categoryHint]} accessibilityLiveRegion="polite">
                    {currentProblem}
                  </Text>
                )}
                <Picker
                  categories={filteredCategories}
                  selectedId={categoryId}
                  onSelect={setCategoryId}
                  quick
                  quickTitle={type === 'income' ? 'Where is it from?' : 'What was it for?'}
                  searchable
                  onSearchFocusChange={setSearchFocused}
                  onAddCategory={openAddCategory}
                />
              </View>
              {type === 'expense' && !editing && categoryId && (
                <AddBudgetCard
                  categoryId={categoryId}
                  parentId={filteredCategories.find((c) => c.id === categoryId)?.parentId ?? null}
                  categories={filteredCategories}
                  date={date}
                  currency={currency}
                  amountMinor={amountMinor}
                  refund={refund}
                  queued={queued}
                />
              )}
            </View>
          )}
        </>
      )}
    </SolidFade>
  );
}
