import { SolidFade } from '@/components/SolidFade';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useMemo, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { pushOnce } from '@/lib/pushOnce';
import { roundedMinor } from '@/lib/round';
import { EmptyState } from '@/components/EmptyState';
import { theme } from '@/constants/theme';
import { useAccent } from '@/theme/AccentContext';
import { usePrivacy } from '@/theme/PrivacyContext';
import { Skeleton } from '@/components/Skeleton';
import { CardRowsSkeleton } from '@/components/ListSkeleton';
import { ListCard } from '@/components/SummaryCard';
import { SettingsRow } from '@/components/SettingsRow';
import { Section } from '@/components/Section';
import { styles } from './profile.styles';
import { trackedSumLines, groupAccountsByType } from './trackedSum';
import { CashHero } from './CashHero';
import { AccountTiles, tileOrder } from './AccountTiles';
import { TrackedCard } from './TrackedCard';
import { LinkTiles } from './LinkTiles';
import { ArchivedAccounts } from './ArchivedAccounts';
import { YouSheets } from './YouSheets';
import { createYouSheets } from './youSheetsStore';
import { useYouData } from './useYouData';
import { withPressedTint } from '@/lib/pressed';

const goEntries = () => router.navigate('/transactions');
const goLoans = () => pushOnce('/loans');
const goFriends = () => pushOnce('/people');
const goFamilySheet = () => pushOnce('/family-sheet');

/**
 * Account balances and management, followed by the tracked balance and shortcuts.
 */
export function YouSection({
  initialList = false,
  onListChange,
}: {
  initialList?: boolean;
  onListChange?: (list: boolean) => void;
} = {}) {
  const { accent } = useAccent();
  const { hideAmounts } = usePrivacy();
  // Which sheet is open lives outside React state: opening or closing one does not redraw the page behind it.
  const [list, setList] = useState(initialList);
  const [switched, setSwitched] = useState(false);
  const [sheets] = useState(createYouSheets);
  const {
    accounts,
    archivedAccounts,
    txCount,
    activeLoanCount,
    peopleCount,
    parts,
    defaultCurrency,
    hasOtherCurrency,
    hasLoans,
    hasUntrackedAssetLoan,
    loaded,
    hasData,
    loadError,
    reload: load,
  } = useYouData();

  // Balances are whole rupees: each account row rounds its own, and the accounts total (sum's first line and
  // card footer) sums those rounded rows, default-currency only, so the list always adds up.
  const dispAccountBalance = (a: (typeof accounts)[number]) => roundedMinor(a.currentBalanceMinor);
  const accountsShown = accounts
    .filter((a) => a.currency === defaultCurrency)
    .reduce((sum, a) => sum + dispAccountBalance(a), 0);
  const sum = trackedSumLines(parts, accountsShown);
  const tiles = useMemo(
    () =>
      tileOrder(
        groupAccountsByType(accounts).flatMap((g) => g.accounts),
        hideAmounts
      ),
    [accounts, hideAmounts]
  );

  // Every total that includes savings is hidden along with the savings rows,
  // otherwise subtracting the visible rows gives the savings back.
  const masked = hideAmounts && accounts.some((a) => a.type === 'savings' && a.currency === defaultCurrency);
  const countedAccounts = accounts.filter((a) => a.currency === defaultCurrency).length;
  const otherCurrencyAccounts = accounts.length - countedAccounts;
  const heroSub = [
    `${countedAccounts} ${countedAccounts === 1 ? 'account' : 'accounts'}`,
    otherCurrencyAccounts > 0 ? `${otherCurrencyAccounts} in another currency` : null,
    masked ? 'savings hidden' : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const showLoans = hasLoans || sum.loansMinor !== 0;
  const showPeople = peopleCount > 0 || sum.peopleMinor !== 0;

  const showTracked = showLoans || showPeople;
  const trackedCard = (
    <TrackedCard
      totalMinor={sum.totalMinor}
      accountsMinor={sum.accountsMinor}
      loansMinor={sum.loansMinor}
      peopleMinor={sum.peopleMinor}
      accountsLabel={hasOtherCurrency ? `Your accounts (${defaultCurrency} only)` : 'Your accounts'}
      showLoans={showLoans}
      showPeople={showPeople}
      untrackedAssetLoan={hasUntrackedAssetLoan}
      hasLoans={hasLoans}
      masked={masked}
      currency={defaultCurrency}
    />
  );

  if (!hasData && loadError)
    return (
      <ScreenLoadError
        title="your accounts"
        message={loadError}
        onRetry={() => void load()}
        embedded
        placement="section"
      />
    );

  if (!loaded && !loadError) {
    // Not a full-screen gate: the shell's header, identity and tabs are already visible; this only fills
    // this section's own space while it loads.
    return (
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.balancePlaceholder}>
          <Skeleton width={120} height={10} radius={5} />
          <Skeleton width={200} height={36} radius={10} />
          <Skeleton width={100} height={10} radius={5} />
        </View>
        <View style={{ marginTop: 24 }}>
          <CardRowsSkeleton rows={4} subtitle />
        </View>
      </View>
    );
  }

  return (
    <SolidFade>
      {loadError && (
        <ScreenLoadError
          title="your data"
          message={loadError}
          onRetry={() => void load()}
          embedded
          placement="section"
        />
      )}

      {accounts.length > 0 && (
        <CashHero
          minor={sum.accountsMinor}
          label={hasOtherCurrency ? `In your accounts (${defaultCurrency} only)` : 'In your accounts'}
          sub={heroSub}
          masked={masked}
          shares={accounts
            .filter((a) => a.currency === defaultCurrency)
            .map((a) => ({ id: a.id, name: a.name, minor: dispAccountBalance(a) }))}
        >
          {showTracked && trackedCard}
        </CashHero>
      )}

      <Section
        compact
        title="Accounts"
        right={
          accounts.length > 0 ? (
            <View style={styles.accountActions}>
              {accounts.length > 1 && (
                <Pressable
                  onPress={() => {
                    setSwitched(true);
                    setList(!list);
                    onListChange?.(!list);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={list ? 'Show account tiles' : 'Show compact account list'}
                  hitSlop={4}
                  style={withPressedTint(accent, styles.layoutButton)}
                >
                  <Feather name={list ? 'grid' : 'list'} size={16} color={theme.colors.link} />
                </Pressable>
              )}
              <Pressable
                onPress={sheets.openAdd}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel="Add an account"
                style={withPressedTint(accent, styles.addLink)}
              >
                <Feather name="plus" size={14} color={theme.colors.link} />
                <Text style={styles.addLinkText}>Add</Text>
              </Pressable>
            </View>
          ) : null
        }
      >
        {accounts.length === 0 ? (
          <EmptyState
            title={archivedAccounts.length > 0 ? 'No accounts in use' : 'Add your first account'}
            subtitle={
              archivedAccounts.length > 0
                ? 'Add one, or unarchive one below.'
                : 'A bank account, cash or a wallet, with what it holds today.'
            }
          >
            <PrimaryButton title="Add an account" onPress={sheets.openAdd} />
          </EmptyState>
        ) : (
          <SolidFade key={list ? 'list' : 'tiles'} play={switched}>
            <AccountTiles
              compact={list && accounts.length > 1}
              accounts={tiles}
              onPress={sheets.openAccount}
            />
          </SolidFade>
        )}

        <ArchivedAccounts accounts={archivedAccounts} onOpen={sheets.openAccount} />
      </Section>

      {accounts.length === 0 && showTracked && <ListCard>{trackedCard}</ListCard>}

      <View style={{ marginTop: 16 }}>
        <LinkTiles
          entries={txCount}
          loans={activeLoanCount}
          friends={peopleCount}
          onEntries={goEntries}
          onLoans={goLoans}
          onFriends={goFriends}
        >
          <SettingsRow
            compact
            divider
            icon="file-account-outline"
            tone="sky"
            label="Family sheet"
            sub="One page for your family"
            onPress={goFamilySheet}
          />
        </LinkTiles>
      </View>

      <YouSheets sheets={sheets} reload={load} />
    </SolidFade>
  );
}
