import { useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Text } from '@/components/Text';
import { Chip } from '@/components/Chip';
import { Account } from '@/types';
import { defaultCurrencyAccountsOf } from '@/lib/account';
import { formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { getGoalReservationSummary, type GoalReservationSummary } from '@/db/goalReservations';
import { styles } from './goals.styles';
import { withPressed } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { selectedFill } from '@/theme/interactionColors';

/**
 * Where a goal's money sits: following an account's balance, or added by hand. Shared by new-goal and detail.
 * Warns if another goal follows the same account, and that switching from hand-tracked sets the amount aside.
 */
export function GoalAccountField({
  accounts,
  accountId,
  tracks,
  onChangeAccount,
  onChangeTracks,
  goalId,
  onProgress,
  manualAmountMinor = 0,
  reserves = false,
  onChangeReserves,
}: {
  accounts: Account[];
  accountId: string | null;
  tracks: boolean;
  reserves?: boolean;
  onChangeReserves?: (reserves: boolean) => void;
  onChangeAccount: (id: string | null) => void;
  onChangeTracks: (tracks: boolean) => void;
  /** The goal being edited, so it doesn't warn about itself. */
  goalId?: string;
  onProgress?: (amount: number) => void;
  /** What was added by hand so far — kept, and back if the goal stops following. */
  manualAmountMinor?: number;
}) {
  const { hideAmounts } = usePrivacy();
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [info, setInfo] = useState<{ id: string; summary: GoalReservationSummary }>();
  const account = accounts.find((a) => a.id === accountId) ?? null;
  const summary = info?.id === accountId ? info?.summary : undefined;
  const other = summary?.follower && summary.follower.id !== goalId ? summary.follower.name : null;
  useEffect(() => {
    let live = true;
    if (!accountId || !tracks) return;
    setFailed(false);
    getGoalReservationSummary(accountId)
      .then((result) => {
        if (!live) return;
        setInfo({ id: accountId, summary: result });
        onProgress?.(result.follower && result.follower.id !== goalId ? 0 : result.availableMinor);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [accountId, tracks, goalId, onProgress, retry]);

  if (accounts.length === 0) return null;
  const showReserve =
    !!onChangeReserves &&
    !!account &&
    account.type !== 'credit_card' &&
    !account.investment &&
    !account.archived;

  return (
    <>
      <Text style={styles.fieldLabel}>Account (optional)</Text>
      <View style={styles.chipRow}>
        <Chip label="None" active={accountId === null} onPress={() => onChangeAccount(null)} />
        {defaultCurrencyAccountsOf(accounts)
          .filter((a) => !a.archived || a.id === accountId)
          .map((a) => (
            <Chip
              key={a.id}
              label={a.name}
              active={accountId === a.id}
              onPress={() => onChangeAccount(a.id)}
            />
          ))}
      </View>

      {account && (
        <>
          <View style={styles.followGroup} accessibilityRole="radiogroup">
            {showReserve && (
              <FollowOption
                first
                on={reserves}
                title={`Reserve from ${account.name}`}
                sub="Set part of it aside for this goal."
                onPress={() => {
                  onChangeTracks(false);
                  onChangeReserves(true);
                }}
              />
            )}
            <FollowOption
              first={!showReserve}
              on={tracks && !reserves}
              title={`Follow ${account.name}`}
              sub="Counts what’s left after goal and wishlist reservations."
              onPress={() => {
                onChangeReserves?.(false);
                onChangeTracks(true);
              }}
            />
            <FollowOption
              on={!tracks && !reserves}
              title="I’ll add money myself"
              sub="The account is only a label."
              onPress={() => {
                onChangeReserves?.(false);
                onChangeTracks(false);
              }}
            />
          </View>
          {tracks &&
            (other ? (
              <Text style={styles.followWarn}>
                {other} already follows {account.name}. Choose another tracking option.
              </Text>
            ) : summary ? (
              <Text style={styles.modalHint}>
                {formatMaskableMoney(summary.availableMinor, { masked: hideAmounts })} available after{' '}
                {formatMaskableMoney(summary.reservedMinor, { masked: hideAmounts })} reserved.
              </Text>
            ) : null)}
          {tracks && failed ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setRetry((n) => n + 1)}
              hitSlop={6}
              style={withPressed()}
            >
              <Text style={styles.followWarn}>Couldn’t refresh progress. Tap to retry.</Text>
            </Pressable>
          ) : tracks && !summary ? (
            <Text style={styles.modalHint}>Checking available balance…</Text>
          ) : null}
          {(tracks || reserves) && manualAmountMinor > 0 && (
            <Text style={styles.modalHint}>
              The {formatMaskableMoney(manualAmountMinor, { masked: hideAmounts })} you added by hand is kept,
              and comes back if you switch back.
            </Text>
          )}
        </>
      )}
    </>
  );
}

function FollowOption({
  first,
  on,
  title,
  sub,
  onPress,
}: {
  first?: boolean;
  on: boolean;
  title: string;
  sub: string;
  onPress: () => void;
}) {
  const { accent } = useAccent();
  return (
    <Pressable
      style={withPressed([
        styles.followOpt,
        first && styles.followOptFirst,
        on && { backgroundColor: selectedFill(accent) },
      ])}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={title}
      accessibilityHint={sub}
    >
      <View style={[styles.followDot, on && styles.followDotOn]} />
      <View style={{ flex: 1 }}>
        <Text style={styles.followTitle}>{title}</Text>
        {on && <Text style={styles.followSub}>{sub}</Text>}
      </View>
    </Pressable>
  );
}
