import { Fragment, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { dueDateLabel } from '@/lib/dueDate';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { formatMoney } from '@/lib/money';
import { dayMonthMaybeYear, weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { parseLocalIsoDate } from '@/lib/date';
import { daysBetween } from '@/lib/report/period';
import { useAccent } from '@/theme/AccentContext';
import { themeInk } from '@/theme/interactionColors';
import { DueGroup, PlanDueItem, PlanRoute, dueTone } from './planOverview';
import { isMoneyIn } from './runway';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

const KIND_LABEL: Record<PlanDueItem['kind'], string> = {
  emi: 'EMI',
  bill: 'Bill',
  income: 'Income',
  transfer: 'Transfer',
};

type FeatherName = React.ComponentProps<typeof Feather>['name'];

function kindIcon(item: PlanDueItem): FeatherName {
  if (item.kind === 'emi' || item.key.startsWith('card-')) return 'credit-card';
  if (item.kind === 'income') return 'arrow-down-left';
  if (item.transfer?.invest) return 'trending-up';
  if (item.kind === 'transfer') return 'repeat';
  return 'file-text';
}

/** A row of a day's card: a payment, or the switch that opens or folds a loan's late EMIs. */
type Row =
  { item: PlanDueItem; lateCount?: number } | { toggle: string; key: string; count: number; open: boolean };

/** A loan's late EMIs, two or more, are one row with their total until opened; the oldest is the one Pay records. */
function foldLateEmis(items: PlanDueItem[], today: string, opened: ReadonlySet<string>): Row[] {
  const late = new Map<string, PlanDueItem[]>();
  for (const item of items) {
    if (item.kind !== 'emi' || !item.loanId || item.dueDate >= today) continue;
    late.set(item.loanId, [...(late.get(item.loanId) ?? []), item]);
  }
  return items.flatMap((item): Row[] => {
    const group = item.kind === 'emi' && item.dueDate < today ? late.get(item.loanId!) : undefined;
    if (!group || group.length < 2) return [{ item }];
    const open = opened.has(item.loanId!);
    const toggle = { toggle: item.loanId!, key: `late-${item.loanId}`, count: group.length, open };
    if (open) return item === group[group.length - 1] ? [{ item }, toggle] : [{ item }];
    if (item !== group[0]) return [];
    const total = group.reduce((sum, each) => sum + each.amountMinor, 0);
    return [{ item: { ...item, amountMinor: total }, lateCount: group.length }, toggle];
  });
}

/**
 * Scheduled's payments, a card per day under its heading (the date, with what leaves or arrives that day), each a
 * compact row: icon, title, when it is late or close, and the amount. A due or close EMI ends in a Pay pill and its row opens the pay
 * sheet; any other EMI opens its loan. A recurring row opens the form where the rule can be edited or paused,
 * and a due "Confirm first" one also carries a Record pill.
 */
export function ComingUpSection({
  groups,
  today,
  onOpen,
  onPay,
  onLoan,
  onRule,
  onRecord,
}: {
  groups: DueGroup[];
  /** YYYY-MM-DD — the day the amber/red tones count from. */
  today: string;
  onOpen: (route: PlanRoute) => void;
  /** Records an EMI as paid — the Pay pill on a due or close EMI. */
  onPay?: (loanId: string) => void;
  onLoan?: (loanId: string) => void;
  onRule?: (ruleId: string) => void;
  /** Records a due "Confirm first" entry — the Record pill on its row. */
  onRecord?: (ruleId: string) => void;
}) {
  const { accent } = useAccent();
  const stacked = useStacked('late');
  const reference = parseLocalIsoDate(today);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const flip = (loanId: string) =>
    setOpened((now) => {
      const next = new Set(now);
      if (!next.delete(loanId)) next.add(loanId);
      return next;
    });
  return (
    <View>
      {groups.map((g) => {
        const late = g.items.some((item) => item.dueDate < g.date);
        return (
          <View key={g.date} style={s.dayBlock}>
            <View style={s.dayHead}>
              <View style={s.dayHeadMain}>
                <View
                  style={[
                    s.dayDot,
                    {
                      backgroundColor: late
                        ? theme.colors.expense
                        : g.date === today
                          ? theme.colors.link
                          : theme.colors.home.secondaryText,
                    },
                  ]}
                />
                <Text style={[s.dayHeadText, late && s.dayHeadLate]} accessibilityRole="header">
                  {g.date === today ? 'Today · ' : ''}
                  {weekdayDayMonthMaybeYear(g.date, reference)}
                </Text>
              </View>
              {g.outMinor > 0 && <Text style={s.dayTotal}>{formatMoney(g.outMinor)}</Text>}
            </View>
            <View style={s.card}>
              {foldLateEmis(g.items, today, opened).map((entry, itemIndex) => {
                if ('toggle' in entry) {
                  const label = entry.open ? 'Show less' : `Show all ${entry.count}`;
                  return (
                    <Pressable
                      key={entry.key}
                      accessibilityRole="button"
                      accessibilityLabel={`${label} overdue EMIs`}
                      accessibilityState={{ expanded: entry.open }}
                      onPress={() => flip(entry.toggle)}
                      style={withPressedTint(accent, [s.fold, s.rowDivider])}
                    >
                      <Text style={s.foldText}>{label}</Text>
                      <Feather
                        name={entry.open ? 'chevron-up' : 'chevron-down'}
                        size={14}
                        color={theme.colors.link}
                      />
                    </Pressable>
                  );
                }
                const { item, lateCount } = entry;
                const tone = dueTone(item, today);
                const payable = !!item.loanId && item.nextInstallment !== false && !!onPay && tone != null;
                const editable = !!item.ruleId && !!onRule;
                const incoming = isMoneyIn(item);
                const recordable = !!item.confirm && !!item.ruleId && !!onRecord && item.dueDate <= today;
                // Money coming in or moving has no red or amber tone, so say in words that it is late.
                const overdueDays =
                  !tone && !item.typed && item.ruleId ? daysBetween(item.dueDate, today) : 0;
                const lateLabel =
                  overdueDays > 0 ? `${overdueDays} day${overdueDays === 1 ? '' : 's'} late` : '';
                // What the icon already says ("Bill", "EMI", "Income") is spoken but not written out.
                const dueText = lateCount
                  ? `${lateCount} overdue since ${dayMonthMaybeYear(item.dueDate, reference)}`
                  : tone
                    ? dueDateLabel(item.dueDate)
                    : '';
                const typedText = item.typed ? 'Typed in already: record or skip' : '';
                const written = [typedText || (item.transfer?.sub ?? dueText), lateLabel]
                  .filter(Boolean)
                  .join(' · ');
                const spoken = [KIND_LABEL[item.kind], written].filter(Boolean).join(', ');
                // The true minus sign on screen, as Home's rows show it.
                const money = `${incoming ? '+' : '−'}${formatMoney(item.amountMinor)}`;
                const row = (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${item.title}, ${spoken}, ${money}${payable ? (lateCount ? ', Pay the oldest' : ', Pay') : ''}`}
                    accessibilityHint={
                      editable ? 'Opens options to edit or pause this scheduled entry' : undefined
                    }
                    onPress={() => {
                      if (payable) onPay!(item.loanId!);
                      else if (item.loanId && onLoan) onLoan(item.loanId);
                      else if (item.ruleId && onRule) onRule(item.ruleId);
                      else onOpen(item.route);
                    }}
                    style={withPressedTint(accent, [
                      s.row,
                      recordable ? s.rowBeforeAction : itemIndex > 0 && s.rowDivider,
                    ])}
                  >
                    <View
                      style={[
                        s.icon,
                        {
                          // One neutral theme tint for every payment; only late (red) and income (green) differ.
                          backgroundColor:
                            tone === 'urgent'
                              ? theme.colors.expenseTint
                              : incoming
                                ? theme.colors.incomeTint
                                : theme.colors.home.control,
                        },
                      ]}
                    >
                      <Feather
                        name={kindIcon(item)}
                        size={16}
                        color={
                          tone === 'urgent'
                            ? theme.colors.expenseText
                            : incoming
                              ? theme.colors.incomeText
                              : theme.colors.ink
                        }
                      />
                    </View>
                    <View style={[s.entry, stacked && s.entryStacked]}>
                      <View style={s.mid}>
                        <Text style={s.title} numberOfLines={stacked ? undefined : 2}>
                          {item.title}
                        </Text>
                        {!!written && (
                          <Text
                            style={[
                              s.sub,
                              (tone === 'urgent' || !!lateLabel) && s.subUrgent,
                              tone === 'soon' && s.subSoon,
                            ]}
                            numberOfLines={stacked ? undefined : 2}
                          >
                            {written}
                          </Text>
                        )}
                      </View>
                      <View style={[s.end, stacked && s.endStacked]}>
                        <Text
                          style={[s.amount, incoming && s.income]}
                          numberOfLines={stacked ? undefined : 1}
                        >
                          {money}
                        </Text>
                        {payable && (
                          <View style={[s.rowAction, s.payPill, { backgroundColor: themeInk(accent) }]}>
                            <Text style={s.payText}>{lateCount ? 'Pay oldest' : 'Pay'}</Text>
                          </View>
                        )}
                        {!payable && !recordable && (
                          <View style={s.rowAction}>
                            <Feather name="chevron-right" size={14} color={theme.colors.home.secondaryText} />
                          </View>
                        )}
                      </View>
                    </View>
                  </Pressable>
                );
                if (!recordable) return <Fragment key={item.key}>{row}</Fragment>;
                // Two targets side by side: the row edits the entry, the pill records it.
                return (
                  <View key={item.key} style={[s.actionRow, itemIndex > 0 && s.rowDivider]}>
                    {row}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Record ${item.title}, ${money}`}
                      onPress={() => onRecord!(item.ruleId!)}
                      style={withPressed(s.recordTarget)}
                    >
                      <View style={[s.rowAction, s.payPill, { backgroundColor: themeInk(accent) }]}>
                        <Text style={s.payText}>Record</Text>
                      </View>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    fold: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      minHeight: 44,
    },
    foldText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    actionRow: { flexDirection: 'row', alignItems: 'center' },
    rowBeforeAction: { flex: 1, paddingRight: 8 },
    recordTarget: { minHeight: 44, justifyContent: 'center', paddingRight: 12 },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.home.edge },
    dayBlock: { marginTop: 10 },
    card: {
      marginHorizontal: 16,
      overflow: 'hidden',
      borderRadius: theme.radius.xl,
      ...theme.shadow.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
    },
    dayHead: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      columnGap: 8,
      marginHorizontal: 26,
      marginBottom: 6,
    },
    dayHeadMain: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 7 },
    dayDot: { width: 7, height: 7, borderRadius: 4 },
    dayHeadText: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    dayHeadLate: { color: theme.colors.expenseText },
    dayTotal: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      fontVariant: ['tabular-nums'],
      color: theme.colors.home.secondaryText,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 46,
      paddingVertical: 5,
      paddingHorizontal: 12,
    },
    icon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    mid: { flex: 1, minWidth: 0 },
    entry: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
    entryStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 4 },
    end: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    endStacked: { flexWrap: 'wrap', justifyContent: 'flex-end' },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 19,
      color: theme.colors.textPrimary,
    },
    sub: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: theme.colors.home.secondaryText,
    },
    subUrgent: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText },
    subSoon: { fontFamily: theme.font.bodyBold, color: theme.colors.warnInk },
    amount: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    income: { color: theme.colors.incomeText },
    // The Pay pill is part of the row, which is the one tap target (44 dp tall at least in practice).
    rowAction: {
      minWidth: 34,
      minHeight: 32,
      paddingHorizontal: 4,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: theme.radius.pill,
    },
    payPill: { paddingHorizontal: 18 },
    payText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.onInk },
  })
);
