import { ScaleButton } from '@/components/ScaleButton';
import { View } from 'react-native';
import { investRuleTitle, type InvestRole } from '@/lib/investment';
import { Text } from '@/components/Text';
import Animated from 'react-native-reanimated';
import { Category, RecurringRule } from '@/types';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { CategoryIcon } from '@/components/CategoryIcon';
import { formatMaskableMoney } from '@/lib/money';
import { useAccent } from '@/theme/AccentContext';
import { ROW_ICON } from '@/features/shared/rowMetrics';
import { styles } from './recurring.styles';
import { ruleCadenceLabel } from './recurring.helpers';
import { ROW_LAYOUT, ROW_EXIT } from '@/lib/animation';
import { weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { joinSub } from '@/lib/categoryLabel';
import { gluePiece, noBreak } from '@/lib/keepTogether';
import { useStacked } from '@/hooks/useStacked';
import { RowRule } from '@/features/shared/RowRule';

/**
 * One rule in the Later or Paused card: category icon, what and when, amount, and a pause switch. Tapping
 * the rest opens the edit sheet. Rows appear immediately; others slide into place on pause or delete.
 */
export function RuleRow({
  rule,
  category,
  parentName,
  accountName,
  index,
  onPress,
  onTogglePause,
  muted,
  masked,
  investRole = null,
  busy,
  currency,
}: {
  rule: RecurringRule;
  category: Category | undefined;
  /** The category's parent, when it is a subcategory. */
  parentName?: string;
  accountName: (id: string) => string;
  /** Position within its own group (running or paused); every row but the first has a line above it. */
  index: number;
  onPress: () => void;
  onTogglePause: () => void;
  muted?: boolean;
  /** A savings or investment rule while those amounts are hidden. */
  masked?: boolean;
  /** A recurring transfer into, out of or between investments: listed as a SIP, a withdrawal or a move. */
  investRole?: InvestRole | null;
  busy?: boolean;
  currency?: string;
}) {
  const { secondary } = useAccent();
  const stacked = useStacked();
  const transfer = rule.type === 'transfer';
  const name = investRole
    ? investRuleTitle(
        investRole,
        accountName(rule.accountId),
        rule.toAccountId ? accountName(rule.toAccountId) : '—'
      )
    : transfer
      ? `${accountName(rule.accountId)} → ${rule.toAccountId ? accountName(rule.toAccountId) : '—'}`
      : (category?.name ?? '—');
  const title = !transfer && rule.note ? rule.note : name;
  const whenParts = [
    ruleCadenceLabel(rule),
    `Next ${weekdayDayMonthMaybeYear(rule.nextRunDate)}`,
    rule.postingMode === 'confirm' && 'Confirm first',
    rule.handEntered && 'Typed in already: record or skip',
    rule.held && 'Kept due: record or skip',
    rule.nextAmountMinor != null && 'One-off amount',
  ];
  const when = joinSub(whenParts);
  // Two lines under the title: when it runs, then where it comes from or goes. Each wraps between its pieces, never
  // inside a date ("Next Tue, 1 Dec"), a cadence or an account ("From SBI").
  const whenShown = joinSub(whenParts.map((part) => part && noBreak(part)));
  const where = (part: string | false | null | undefined) => part && gluePiece(part);
  return (
    <Animated.View
      layout={ROW_LAYOUT}
      exiting={ROW_EXIT}
      style={[styles.row, stacked && styles.ruleStacked, muted && styles.rowMuted]}
    >
      {index > 0 && <RowRule />}
      <ScaleButton
        style={[styles.ruleMain, stacked && styles.ruleMainStacked]}
        onPress={onPress}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${when}. ${formatMaskableMoney(rule.nextAmountMinor ?? rule.amountMinor, { masked, currency })}. Open scheduled entry`}
      >
        <CategoryIcon
          name={
            investRole === 'invest'
              ? 'trending-up'
              : transfer
                ? 'swap-horizontal'
                : (category?.icon ?? 'repeat')
          }
          color={transfer ? secondary : category?.color}
          square={ROW_ICON}
          size={18}
        />
        <View style={styles.ruleCopy}>
          <Text style={styles.rowTitle}>{title}</Text>
          <Text style={styles.rowSub}>{whenShown}</Text>
          <Text style={[styles.rowSub, styles.rowSubNext]}>
            {transfer
              ? investRole
                ? where(investRole === 'invest' ? `From ${accountName(rule.accountId)}` : 'Investment')
                : 'Transfer'
              : joinSub([
                  rule.note && where(name),
                  where(parentName),
                  where(`${rule.type === 'income' ? 'Into' : 'From'} ${accountName(rule.accountId)}`),
                ])}
          </Text>
        </View>
      </ScaleButton>
      <View style={[styles.ruleSide, stacked && styles.ruleSideStacked]}>
        <ScaleButton
          style={styles.amountButton}
          onPress={onPress}
          disabled={busy}
          importantForAccessibility="no"
          accessibilityElementsHidden
        >
          <Text style={[styles.ruleAmount, rule.type === 'income' && styles.income]}>
            {/* Bills read in ink with no sign, as on Plan’s Coming up; only money in is green with a "+". */}
            {rule.type === 'income' ? '+' : ''}
            {formatMaskableMoney(rule.nextAmountMinor ?? rule.amountMinor, { masked, currency })}
          </Text>
        </ScaleButton>
        <ToggleSwitch
          value={rule.active}
          onChange={() => {
            if (!busy) onTogglePause();
          }}
          accessibilityLabel={`${title}, ${rule.active ? 'running' : 'paused'}`}
          disabled={busy}
        />
      </View>
    </Animated.View>
  );
}
