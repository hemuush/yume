import { tile } from '@/components/screenStyles';
import { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { pushOnce } from '@/lib/pushOnce';
import { getGoalReservationSummary, GoalReservationSummary } from '@/db/goalReservations';
import { Account } from '@/types';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { theme } from '@/constants/theme';
import { FigureFacts } from '@/features/shared/FigureFacts';
import { SheetSection } from '@/features/shared/SheetSection';
import { InsightRow, InsightTile } from '@/components/InsightCard';
import { themedStyles } from '@/theme/themedStyles';

/** Account-level earmarks; totals include archived and completed goals. */
export function AccountReservations({
  account,
  onNavigate,
}: {
  account: Account;
  /** Closes the sheet this is on, then goes there. */
  onNavigate: (go: () => void) => void;
}) {
  const [summary, setSummary] = useState<GoalReservationSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const { hideAmounts } = usePrivacy();
  useEffect(() => {
    let live = true;
    setSummary(null);
    setFailed(false);
    getGoalReservationSummary(account.id)
      .then((s) => {
        if (live) setSummary(s);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [account.id, account.currentBalanceMinor, retry]);
  const money = (minor: number) =>
    formatMaskableMoney(minor, { currency: account.currency, masked: hideAmounts });
  if (failed)
    return (
      <View style={styles.card}>
        <Text style={styles.hint}>Couldn’t load goal reservations.</Text>
        <PrimaryButton
          compact
          variant="secondary"
          title="Retry reservations"
          onPress={() => setRetry((n) => n + 1)}
        />
      </View>
    );
  if (!summary || summary.goals.length === 0) return null;
  return (
    <SheetSection title="Kept for your goals" note="Money stays in this account">
      <FigureFacts
        facts={[
          { label: 'Reserved', value: money(summary.reservedMinor) },
          { label: 'Available to reserve', value: money(summary.availableMinor) },
        ]}
      />
      {summary.follower && (
        <Text style={styles.hint}>
          {summary.follower.name} follows what’s available, so a new reservation lowers it.
        </Text>
      )}
      {summary.shortfallMinor > 0 && (
        <Text style={styles.warning}>Balance is {money(summary.shortfallMinor)} below reservations.</Text>
      )}
      <InsightTile>
        {summary.goals.map((goal, i) => (
          <InsightRow
            key={goal.id}
            divider={i > 0}
            label={goal.name}
            detail={
              goal.wish
                ? 'Reserved for wishlist'
                : goal.archived
                  ? 'Archived · still reserved'
                  : 'Reserved for goal'
            }
            value={money(goal.reservedMinor)}
          />
        ))}
      </InsightTile>
      <PrimaryButton
        compact
        variant="secondary"
        title="Manage goals"
        onPress={() => onNavigate(() => pushOnce('/savings-goals'))}
      />
    </SheetSection>
  );
}
const styles = themedStyles(() =>
  StyleSheet.create({
    card: { ...tile(), paddingVertical: 14, gap: 8, marginBottom: theme.space.group },
    hint: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
    warning: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.expenseText },
  })
);
