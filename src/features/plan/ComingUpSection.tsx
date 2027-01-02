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
import { screenStyles, SCREEN } from '@/components/screenStyles';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GAP, ROW_GLYPH } from '@/components/rowMetrics';
import { DueGroup, PlanDueItem, PlanRoute, dueTone } from './planOverview';
import { isMoneyIn } from './runway';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';
import { FoldChevron } from '@/components/FoldChevron';
import { RowRule } from '@/features/shared/RowRule';
import { LINK, SECTION_GAP, SECTION_TITLE } from '@/constants/textStyles';

/** The gap above each date's heading on Scheduled. */
export const DAY_GAP = 20;

const KIND_LABEL: Record<PlanDueItem['kind'], string> = {
  emi: 'EMI',
  bill: 'Bill',
  income: 'Income',
  transfer: 'Transfer',
};

type FeatherName = React.ComponentProps<typeof Feather>['name'];

/** What a payment is, in the words under its title. */
function typeText(item: PlanDueItem): string {
  if (item.key.startsWith('card-')) return 'Card bill';
  if (item.kind === 'emi') return 'Loan EMI';
  return item.category ?? KIND_LABEL[item.kind];
}

/** How far off a day still to come is, for the chip beside its date. */
function daysAway(date: string, today: string): string | null {
  const days = daysBetween(today, date);
  if (days <= 0) return null;
  return days === 1 ? 'tomorrow' : `in ${days} days`;
}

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
 * Scheduled's payments, a tile per day under its heading (the date, with what leaves or arrives that day), each a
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
        const away = daysAway(g.date, today);
        return (
          <View key={g.date} style={s.dayBlock}>
            <View style={s.dayHead}>
              <View style={s.dayHeadMain}>
                <Text style={[s.dayHeadText, late && s.dayHeadLate]} accessibilityRole="header">
                  {g.date === today ? 'Today · ' : ''}
                  {weekdayDayMonthMaybeYear(g.date, reference)}
                </Text>
                {away && (
                  <View style={s.awayChip}>
                    <Text style={s.awayText}>{away}</Text>
                  </View>
                )}
              </View>
              {g.outMinor > 0 && <Text style={s.dayTotal}>{formatMoney(g.outMinor)}</Text>}
            </View>
            <View style={screenStyles.card}>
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
                      style={withPressedTint(accent, s.fold)}
                    >
                      <RowRule />
                      <Text style={s.foldText}>{label}</Text>
                      <FoldChevron open={entry.open} size={14} color={theme.colors.link} />
                    </Pressable>
                  );
                }
                const { item, lateCount } = entry;
                const tone = dueTone(item, today);
                const payable = !!item.loanId && item.nextInstallment !== false && !!onPay && tone != null;
                const editable = !!item.ruleId && !!onRule;
                const incoming = isMoneyIn(item);
                const badge =
                  tone === 'urgent' ? 'bad' : tone === 'soon' ? 'warn' : incoming ? 'good' : 'plain';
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
                const due = [typedText || (item.transfer?.sub ?? dueText), lateLabel]
                  .filter(Boolean)
                  .join(' · ');
                // The heading says how far off the day is, so a row only says when its payment is late or due now;
                // otherwise it says what kind of payment it is.
                const plain = !typedText && !lateCount && !lateLabel && tone !== 'urgent';
                const written = plain ? (item.transfer?.sub ?? typeText(item)) : due;
                const spoken = [KIND_LABEL[item.kind], due].filter(Boolean).join(', ');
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
                    style={withPressedTint(accent, [s.row, recordable && s.rowBeforeAction])}
                  >
                    {!recordable && itemIndex > 0 && <RowRule />}
                    <IconBadge tone={badge}>
                      <Feather name={kindIcon(item)} size={ROW_GLYPH} color={badgeInk(badge)} />
                    </IconBadge>
                    <View style={[s.entry, stacked && s.entryStacked]}>
                      <View style={s.mid}>
                        <Text style={s.title} numberOfLines={stacked ? undefined : 2}>
                          {item.title}
                        </Text>
                        {!!written && (
                          <Text
                            style={[s.sub, (tone === 'urgent' || !!lateLabel) && s.subUrgent]}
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
                        {/* Pay and the chevron share one slot, so every amount in a card ends on the same edge. */}
                        {(payable || !recordable) && (
                          <View style={!stacked && s.slot}>
                            {payable ? (
                              <View style={screenStyles.pill}>
                                <Text style={screenStyles.pillText}>{lateCount ? 'Pay oldest' : 'Pay'}</Text>
                              </View>
                            ) : (
                              <View style={s.rowAction}>
                                <Feather name="chevron-right" size={14} color={theme.colors.textSecondary} />
                              </View>
                            )}
                          </View>
                        )}
                      </View>
                    </View>
                  </Pressable>
                );
                if (!recordable) return <Fragment key={item.key}>{row}</Fragment>;
                // Two targets side by side: the row edits the entry, the pill records it.
                return (
                  <View key={item.key} style={s.actionRow}>
                    {itemIndex > 0 && <RowRule />}
                    {row}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Record ${item.title}, ${money}`}
                      onPress={() => onRecord!(item.ruleId!)}
                      style={withPressed(s.recordTarget)}
                    >
                      <View style={screenStyles.pill}>
                        <Text style={screenStyles.pillText}>Record</Text>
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
    foldText: LINK,
    actionRow: { flexDirection: 'row', alignItems: 'center' },
    rowBeforeAction: { flex: 1, paddingRight: 8 },
    recordTarget: { minHeight: 48, justifyContent: 'center' },
    // A little tighter than a section's usual gap: the dates follow each other as one list.
    dayBlock: { marginTop: DAY_GAP },
    dayHead: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      columnGap: 8,
      marginHorizontal: SCREEN.gutter,
      marginBottom: SECTION_GAP.bottom - 2,
    },
    dayHeadMain: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 7 },
    dayHeadText: { ...SECTION_TITLE, flexShrink: 1, fontVariant: ['tabular-nums'] },
    dayHeadLate: { color: theme.colors.expenseText },
    awayChip: {
      paddingHorizontal: 8,
      paddingVertical: 1,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.primaryTint,
    },
    awayText: { fontFamily: theme.font.bodyMedium, fontSize: 11, lineHeight: 16, color: theme.colors.link },
    dayTotal: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textSecondary,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 54,
      paddingVertical: 10,
    },
    mid: { flex: 1, minWidth: 0 },
    entry: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
    entryStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 4 },
    end: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    endStacked: { flexWrap: 'wrap', justifyContent: 'flex-end' },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    sub: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    subUrgent: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText },
    amount: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    income: { color: theme.colors.incomeText },
    // The Pay pill is part of the row, which is the one tap target.
    rowAction: { minWidth: 20, minHeight: 36, justifyContent: 'center', alignItems: 'flex-end' },
    // Wide enough for the Pay pill; the chevron sits at its end.
    slot: { minWidth: 56, alignItems: 'flex-end', justifyContent: 'center' },
  })
);
