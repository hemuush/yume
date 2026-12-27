import { sharedProduct } from '@/lib/productLink';
import { getSharedPayloads, clearSharedPayloads } from 'expo-sharing';
import { Wishlist } from './Wishlist';
import { ChoiceRow } from '@/components/ChoiceRow';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { Appear } from '@/components/Appear';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { pushOnce } from '@/lib/pushOnce';
import { usePullRefresh } from '@/hooks/usePullRefresh';
import { Pressable, View, RefreshControl } from 'react-native';
import { Text } from '@/components/Text';
import { withPressed } from '@/lib/pressed';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { listAccounts } from '@/db/ledger';
import { listSavingsGoals } from '@/db/savingsGoals';
import { Account, SavingsGoal } from '@/types';
import { theme } from '@/constants/theme';
import { HeaderIconButton } from '@/components/AppHeader';
import { SkyHeader, HeaderSummary } from '@/components/SkyHeader';
import ReanimatedAnimated from 'react-native-reanimated';
import { SolidFade } from '@/components/SolidFade';
import { usePrivacy } from '@/theme/PrivacyContext';
import { formatMoney } from '@/lib/money';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { AddButton } from '@/components/AddButton';
import { EmptyState } from '@/components/EmptyState';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { SummarySkeleton } from '@/components/ListSkeleton';
import { Skeleton } from '@/components/Skeleton';
import { GoalTile } from '@/features/goals/GoalTile';
import Feather from '@expo/vector-icons/Feather';
import { reuseUnchanged } from '@/lib/stableData';
import { HomeWallpaper } from '@/components/HomeWallpaper';
import { orderGoalsForGrid, summarizeGoals } from '@/features/goals/goalPlan';
import { GoalsHero } from '@/features/goals/GoalsHero';
import { useToday } from '@/hooks/useToday';
import { AddGoalModal } from '@/features/goals/AddGoalModal';
import { GoalOverviewModal } from '@/features/goals/GoalOverviewModal';
import { GoalLetterSheet } from '@/features/goals/GoalLetterSheet';
import { useGoalLetter } from '@/features/goals/useGoalLetter';
import { ContributeModal } from '@/features/goals/ContributeModal';
import { PrimaryButton } from '@/components/PrimaryButton';
import { styles } from '@/features/goals/goals.styles';
import { showAlert } from '@/components/AppDialog';
import { useStacked } from '@/hooks/useStacked';

// The totals card is drawn again only when the totals change, not for a sheet opening.
const Totals = memo(GoalsHero);

export default function GoalsWorkspace() {
  const insets = useSafeAreaInsets();
  const stacked = useStacked();
  const { hideAmounts } = usePrivacy();
  // The header sits over the page and shrinks as it scrolls.
  const { collapse, headerHeight, scrollHandler, scrollRef } = useCollapsingHeader('goals');
  const [allGoals, setAllGoals] = useState<SavingsGoal[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  // What is held, so a reload that found nothing new sets no state, and a goal that did not change stays the same object
  // (its row is not drawn again).
  const heldGoals = useRef<SavingsGoal[]>([]);
  const heldAccounts = useRef<Account[]>([]);
  const [draggingWish, setDraggingWish] = useState(false);
  const [wishlist, setWishlist] = useState(false);
  const [shared, setShared] = useState<ReturnType<typeof sharedProduct>>(null);
  const [newWish, setNewWish] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [addVisible, setAddVisible] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [contributingGoal, setContributingGoal] = useState<SavingsGoal | null>(null);

  const request = useRef(0);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      request.current += 1;
    };
  }, []);

  const loadGoals = useCallback(async () => {
    const id = ++request.current;
    const [goals, accs] = await Promise.all([listSavingsGoals(true), listAccounts(true)]);
    if (!active.current || id !== request.current) return;
    const nextGoals = reuseUnchanged(heldGoals.current, goals);
    if (nextGoals !== heldGoals.current) {
      heldGoals.current = nextGoals;
      setAllGoals(nextGoals);
    }
    const nextAccounts = reuseUnchanged(heldAccounts.current, accs);
    if (nextAccounts !== heldAccounts.current) {
      heldAccounts.current = nextAccounts;
      setAccounts(nextAccounts);
    }
  }, []);
  const { loaded, hasData, loadError, reload: load } = useScreenLoad(loadGoals);
  const pull = usePullRefresh(load, headerHeight);
  const {
    view,
    goal: goalId,
    add,
  } = useLocalSearchParams<{
    view?: string;
    goal?: string;
    add?: string;
  }>();
  const handledView = useRef(false);
  useEffect(() => {
    if (!view) {
      handledView.current = false;
      return;
    }
    if (!loaded || loadError || handledView.current) return;
    handledView.current = true;
    if (view === 'wishlist' || view === 'share') {
      setWishlist(true);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
    if (view === 'share') {
      try {
        const payload = getSharedPayloads().find((p) => p.shareType === 'url' || p.shareType === 'text');
        const draft = payload && sharedProduct(payload.value);
        clearSharedPayloads();
        if (draft) {
          setShared(draft);
          setNewWish(true);
        } else showAlert('No product link found', 'Share a product page with an https:// link.');
      } catch {
        showAlert('Couldn’t read this share', 'Paste the product link into a new wish instead.');
      }
    }
    router.setParams({ view: undefined });
  }, [view, loaded, loadError, scrollRef]);
  useEffect(() => {
    if (!loaded || loadError || (!goalId && add !== '1')) return;
    setWishlist(false);
    if (add === '1') setAddVisible(true);
    else {
      const goal = allGoals.find((g) => g.id === goalId);
      if (!goal) showAlert('Goal unavailable', 'This goal no longer exists.');
      if (goal?.archived) setShowArchived(true);
      setEditingGoal(goal ?? null);
    }
    router.setParams({ goal: undefined, add: undefined });
  }, [loaded, loadError, goalId, add, allGoals]);

  const letter = useGoalLetter({
    goals: allGoals,
    paused:
      wishlist || hideAmounts || addVisible || !!editingGoal || !!contributingGoal || !!goalId || add === '1',
    onRevealed: useCallback((id: string) => {
      heldGoals.current = heldGoals.current.map((g) => (g.id === id ? { ...g, letterRevealed: true } : g));
      setAllGoals(heldGoals.current);
    }, []),
  });

  const activeGoals = useMemo(() => allGoals.filter((g) => !g.archived), [allGoals]);
  const archivedGoals = useMemo(() => allGoals.filter((g) => g.archived), [allGoals]);
  const visibleGoals = showArchived ? archivedGoals : activeGoals;
  const today = useToday();
  const tileGoals = useMemo(
    () => (hideAmounts ? visibleGoals : orderGoalsForGrid(visibleGoals, today)),
    [visibleGoals, today, hideAmounts]
  );
  const totals = useMemo(() => summarizeGoals(activeGoals, today), [activeGoals, today]);
  const accountsById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const selectedGoal = allGoals.find((g) => g.id === editingGoal?.id);
  useEffect(() => {
    if (loaded && !loadError && editingGoal && !selectedGoal) setEditingGoal(null);
  }, [loaded, loadError, editingGoal, selectedGoal]);

  if (!hasData && loadError)
    return <ScreenLoadError title="Goals" message={loadError} onRetry={() => void load()} />;

  if (!loaded && !loadError) {
    return (
      <View style={styles.container}>
        <HomeWallpaper />
        <SkyHeader title="Goals" showBack wallpaper />
        {/* Shaped like the page: the two tabs, the totals card, the first goals. */}
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading goals">
          <View style={styles.tabsSpace} />
          <SummarySkeleton />
          <View style={styles.grid}>
            {[0, 1].map((i) => (
              <View key={i} style={[styles.tileSkeleton, stacked && styles.tileSkeletonWide]}>
                <Skeleton width={90} height={13} radius={4} />
                <Skeleton width={110} height={6} radius={3} />
                <Skeleton width={70} height={10} radius={4} />
              </View>
            ))}
          </View>
        </View>
      </View>
    );
  }

  const content = (
    <>
      {loadError && (
        <Appear style={styles.errorBanner}>
          <Text style={styles.errorTitle}>Couldn’t load your goals</Text>
          <Text style={styles.errorDetail}>{loadError}</Text>
          <PrimaryButton title="Retry" compact variant="secondary" onPress={() => void load()} />
        </Appear>
      )}

      <View style={{ height: theme.layout.screenTopGap }} />

      {visibleGoals.length === 0 ? (
        <EmptyState
          scene="grow"
          title={showArchived ? 'No archived goals' : 'No savings goals yet'}
          subtitle={
            showArchived
              ? undefined
              : 'Set something you’re saving toward: a trip, an emergency fund, a big purchase.'
          }
        >
          {!showArchived && <PrimaryButton title="Create a goal" onPress={() => setAddVisible(true)} />}
        </EmptyState>
      ) : (
        <>
          {!showArchived && <Totals totals={totals} />}
          <View style={styles.grid}>
            {tileGoals.map((goal) => (
              <GoalTile
                key={goal.id}
                fullWidth={stacked}
                goal={goal}
                account={accountsById.get(goal.linkedAccountId ?? '')}
                onOpen={setEditingGoal}
                onContribute={setContributingGoal}
              />
            ))}
            {!showArchived && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Create a goal"
                onPress={() => setAddVisible(true)}
                style={withPressed(styles.newTile)}
              >
                <Feather name="plus" size={18} color={theme.colors.action} />
                <Text style={styles.newText}>New goal</Text>
              </Pressable>
            )}
          </View>
        </>
      )}
    </>
  );
  const workspaceSheets = (
    <>
      <AddGoalModal
        visible={addVisible}
        accounts={accounts}
        onClose={() => setAddVisible(false)}
        onCreated={async () => {
          setAddVisible(false);
          await load();
        }}
      />

      {selectedGoal && (
        <GoalOverviewModal
          key={selectedGoal.id}
          goal={selectedGoal}
          accounts={accounts}
          onClose={() => setEditingGoal(null)}
          onChanged={load}
          onMoveMoney={(accountId) => {
            setEditingGoal(null);
            pushOnce(`/add-transaction?type=transfer&toAccountId=${encodeURIComponent(accountId)}`);
          }}
        />
      )}

      {letter.goal && !hideAmounts && !addVisible && !editingGoal && !contributingGoal && (
        <GoalLetterSheet letter={letter} goal={letter.goal} />
      )}

      <ContributeModal
        goal={contributingGoal}
        onClose={() => setContributingGoal(null)}
        onContributed={async () => {
          setContributingGoal(null);
          await load();
        }}
      />
    </>
  );
  return (
    <View style={styles.container}>
      <HomeWallpaper />
      <SkyHeader
        collapse={collapse}
        listInset={headerHeight}
        summary={
          !wishlist && !hideAmounts && activeGoals.length > 0 ? (
            <HeaderSummary
              figure={formatMoney(totals.savedMinor)}
              rest="saved"
              dot={theme.colors.slice.saved}
            />
          ) : undefined
        }
        title="Goals"
        showBack
        wallpaper
        actions={
          wishlist ? (
            hideAmounts ? undefined : (
              <AddButton onPress={() => setNewWish(true)} label="+ Add" accessibilityLabel="Add a wish" />
            )
          ) : (
            <>
              <HeaderIconButton
                icon={showArchived ? 'eye-off' : 'archive'}
                glass
                onPress={() => {
                  setShowArchived((v) => !v);
                  scrollRef.current?.scrollTo({ y: 0, animated: false });
                }}
                label={showArchived ? 'Hide archived goals' : 'Show archived goals'}
                badge={!showArchived && archivedGoals.length > 0}
              />
              <AddButton onPress={() => setAddVisible(true)} label="+ Add" />
            </>
          )
        }
      />
      <View style={{ flex: 1 }}>
        <ReanimatedAnimated.ScrollView
          ref={scrollRef}
          onScroll={scrollHandler}
          refreshControl={<RefreshControl {...pull} enabled={!wishlist} />}
          scrollEnabled={!draggingWish}
          scrollEventThrottle={16}
          contentContainerStyle={{
            paddingTop: headerHeight,
            paddingBottom: theme.layout.screenScrollPad + insets.bottom,
          }}
        >
          <ChoiceRow
            label="Goals view"
            style={{ marginHorizontal: 16, marginTop: 8, marginBottom: 8 }}
            value={wishlist ? 'wishlist' : 'goals'}
            options={[
              { value: 'goals', label: 'Savings goals' },
              { value: 'wishlist', label: 'Wishlist' },
            ]}
            onChange={(value) => {
              setWishlist(value === 'wishlist');
              setShowArchived(false);
              setNewWish(false);
              setShared(null);
              scrollRef.current?.scrollTo({ y: 0, animated: false });
            }}
          />
          <SolidFade key={wishlist ? 'wishlist' : 'goals'}>
            {wishlist ? (
              <Wishlist
                onAllocationChange={load}
                onDrag={setDraggingWish}
                shared={shared}
                onAdd={() => setNewWish(true)}
                adding={newWish}
                closeAdd={() => {
                  setNewWish(false);
                  setShared(null);
                }}
              />
            ) : (
              content
            )}
          </SolidFade>
        </ReanimatedAnimated.ScrollView>
      </View>
      {workspaceSheets}
    </View>
  );
}
