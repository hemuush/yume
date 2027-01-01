import { FormError } from '@/components/FormError';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { pushOnce } from '@/lib/pushOnce';
import { Text } from '@/components/Text';
import { Chip } from '@/components/Chip';
import { PrimaryButton } from '@/components/PrimaryButton';
import { RecurringRule, Account, SavingsGoal } from '@/types';
import {
  getAnnualBillGoal,
  prepareAnnualBill,
  unlinkAnnualBill,
  annualPreparation,
  matchGoalToAnnualBill,
} from '@/db/annualBills';
import { listSavingsGoals } from '@/db/savingsGoals';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { toLocalIsoDate } from '@/lib/date';
import { dayMonthYear } from '@/lib/dateLabels';
import { formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { errorMessage } from '@/lib/errorMessage';
import { plural } from '@/lib/plural';
import { styles } from './recurring.styles';
import { FigureFacts } from '@/features/shared/FigureFacts';
import { SheetSection } from '@/features/shared/SheetSection';
import { InsightRow, InsightDisclosure, InsightTile } from '@/components/InsightCard';

/** A yearly bill's own card: what to put aside for it each month, and the goal that holds it. */
export function AnnualBillPreparation({
  rule,
  accounts,
  onNavigate,
  sensitive = false,
}: {
  rule: RecurringRule;
  accounts: Account[];
  /** Closes the sheet this is on, then goes there. */
  onNavigate: (go: () => void) => void;
  sensitive?: boolean;
}) {
  const [goal, setGoal] = useState<Awaited<ReturnType<typeof getAnnualBillGoal>>>(null);
  const [reserving, setReserving] = useState<SavingsGoal[]>([]);
  // Raised to read it all again.
  const [revision, setRevision] = useState(0);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const { hideAmounts } = usePrivacy();
  // The bill and what is set aside are in the rule's own account currency, which may not be the default.
  const currency = accounts.find((a) => a.id === rule.accountId)?.currency;
  const eligible = accounts.filter(
    (a) => !a.archived && !a.investment && a.type !== 'credit_card' && a.currency === currency
  );
  // A goal in another currency can't pay this bill.
  const goals = reserving.filter(
    (g) => accounts.find((a) => a.id === g.linkedAccountId)?.currency === currency
  );
  useEffect(() => {
    let live = true;
    setLoaded(false);
    setError(null);
    Promise.all([getAnnualBillGoal(rule.id), listSavingsGoals()])
      .then(([linked, all]) => {
        if (!live) return;
        setGoal(linked);
        setReserving(all.filter((g) => g.reservesAccount));
        setLoaded(true);
      })
      .catch((e) => {
        if (!live) return;
        setError(errorMessage(e));
        setLoaded(true);
      });
    return () => {
      live = false;
    };
    // The goal follows the bill, so an edited or paid bill reads it again.
  }, [rule.id, rule.nextRunDate, rule.amountMinor, rule.nextAmountMinor, revision]);
  const run = useSaveOnce(async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setRevision((v) => v + 1);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  });
  const plan = annualPreparation(
    rule.nextAmountMinor ?? rule.amountMinor,
    goal?.reserved_amount_minor ?? 0,
    rule.nextRunDate,
    toLocalIsoDate(new Date())
  );
  const hidePreparation = hideAmounts && (sensitive || !!goal);
  const money = (minor: number) => formatMaskableMoney(minor, { currency, masked: hidePreparation });
  // A goal with a target or date of its own (one picked for the bill, or set before the goal followed it).
  const outOfStep =
    !!goal &&
    goal.target_amount_minor != null &&
    (goal.target_amount_minor !== (rule.nextAmountMinor ?? rule.amountMinor) ||
      goal.target_date !== rule.nextRunDate);
  return (
    <SheetSection title="Prepare for this bill" note={`Due ${dayMonthYear(rule.nextRunDate)}`}>
      <FormError message={error} />
      {error && !busy ? (
        <PrimaryButton compact variant="secondary" title="Retry" onPress={() => setRevision((v) => v + 1)} />
      ) : !loaded ? (
        <Text style={styles.modalHint}>Loading…</Text>
      ) : goal ? (
        <>
          <FigureFacts
            facts={[
              {
                label: 'Annual bill',
                value: formatMaskableMoney(rule.nextAmountMinor ?? rule.amountMinor, {
                  currency,
                  masked: hideAmounts && sensitive,
                }),
              },
              { label: 'Set aside', value: money(goal.reserved_amount_minor) },
              { label: 'Still needed', value: money(plan.remainingMinor) },
            ]}
          />
          <Text style={styles.modalHint}>
            {!rule.active
              ? 'This bill is paused.'
              : plan.overdue
                ? 'This bill is overdue.'
                : !hidePreparation && plan.remainingMinor === 0
                  ? 'Fully set aside.'
                  : `${money(plan.perMonthMinor)} a month for ${plural(plan.months, 'month')}.`}
          </Text>
          <InsightTile>
            <InsightRow
              label={goal.name}
              detail={goal.archived ? 'Goal · archived' : 'Goal'}
              onPress={() => onNavigate(() => pushOnce(`/savings-goals?goal=${goal.id}`))}
            />
          </InsightTile>
          {outOfStep && rule.active && !goal.archived && (
            <>
              <Text style={styles.modalHint}>
                The goal is for {money(goal.target_amount_minor!)}
                {goal.target_date ? ` by ${dayMonthYear(goal.target_date)}` : ''}.
              </Text>
              <PrimaryButton
                compact
                variant="secondary"
                title="Match the goal to this bill"
                loading={busy}
                onPress={() => void run(() => matchGoalToAnnualBill(rule.id))}
              />
            </>
          )}
          <Text style={styles.modalHint}>
            When the bill is paid, this money is released and the goal starts on the next one.
          </Text>
          <InsightDisclosure title="Unlink the goal">
            <PrimaryButton
              compact
              variant="secondary"
              title="Unlink"
              loading={busy}
              onPress={() => void run(() => unlinkAnnualBill(rule.id))}
            />
            <Text style={styles.modalHint}>
              The goal keeps its money and its target. Release the money from the goal once the bill is paid.
            </Text>
          </InsightDisclosure>
        </>
      ) : (
        <>
          <FigureFacts
            facts={[
              {
                label: plan.overdue ? 'Needed now' : 'Set aside each month',
                value: money(plan.overdue ? plan.remainingMinor : plan.perMonthMinor),
              },
              { label: 'Annual bill', value: money(rule.nextAmountMinor ?? rule.amountMinor) },
            ]}
          />
          <Text style={styles.modalHint}>The money stays in your account, set aside by a goal.</Text>
          {!eligible.length && !goals.length && (
            <Text style={styles.modalHint}>Add a bank or savings account in this bill’s currency first.</Text>
          )}
          {!rule.active ? (
            <Text style={styles.modalHint}>Resume this entry to set money aside for it.</Text>
          ) : (
            <InsightDisclosure title="Set money aside">
              {goals.length > 0 && (
                <>
                  <Text style={styles.fieldLabel}>In a goal you have</Text>
                  <View style={styles.chipRow}>
                    {goals.map((g) => (
                      <Chip
                        key={g.id}
                        label={g.name}
                        active={goalId === g.id}
                        onPress={() => {
                          setGoalId(g.id);
                          setAccountId(null);
                        }}
                      />
                    ))}
                  </View>
                </>
              )}
              {eligible.length > 0 && (
                <>
                  <Text style={styles.fieldLabel}>In a new goal, held in</Text>
                  <View style={styles.chipRow}>
                    {eligible.map((a) => (
                      <Chip
                        key={a.id}
                        label={a.name}
                        active={accountId === a.id}
                        onPress={() => {
                          setAccountId(a.id);
                          setGoalId(null);
                        }}
                      />
                    ))}
                  </View>
                </>
              )}
              <PrimaryButton
                title={goalId ? 'Use this goal' : 'Create goal'}
                loading={busy}
                disabled={busy || (!goalId && !accountId)}
                onPress={() =>
                  void run(() => prepareAnnualBill(rule.id, goalId ? { goalId } : { accountId: accountId! }))
                }
              />
            </InsightDisclosure>
          )}
        </>
      )}
    </SheetSection>
  );
}
