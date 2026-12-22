import { memo, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Collapsible } from '@/components/Collapsible';
import { LoadingRows } from '@/components/ListSkeleton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { TransactionRow } from '@/features/transactions/TransactionRow';
import { TransactionDetailModal } from '@/features/transactions/TransactionDetailModal';
import { useStacked } from '@/hooks/useStacked';
import { dayMonth, longMonth, shortMonth, weekdayDayMonth } from '@/lib/dateLabels';
import { reportColor } from '@/lib/categoryTone';
import { withPressed } from '@/lib/pressed';
import { roundedMinor } from '@/lib/round';
import type { CategoryBreakdownItem } from '@/db/reports';
import type { Category, DateRange, Transaction } from '@/types';
import { barKey, entryBars, spentBy } from './entryBars';
import { ReportError } from './ReportError';
import { reportMoney as money } from './reportMoney';
import { useCategoryEntries } from './useCategoryEntries';
import type { BudgetRowLine } from './useReportsData';

const BARS = 64;
const PAGE = 30;

/**
 * A category opened from its block: what it came to, the days it was spent on and the entries behind it. Tapping a day
 * leaves only that day's entries; tapping an entry opens it in place.
 */
export const CategoryPanel = memo(function CategoryPanel({
  item,
  previousMinor,
  against,
  spentMinor,
  budget,
  range,
  byMonth,
  periodName,
  version,
  categories,
  catById,
  onClose,
  onOpenCategory,
  onChanged,
}: {
  item: CategoryBreakdownItem;
  /** The same category in the period compared with; null when there is nothing to compare. */
  previousMinor: number | null;
  /** "1 Nov to 22 Nov" */
  against: string;
  /** All the period's spending. */
  spentMinor: number;
  budget: BudgetRowLine | undefined;
  range: DateRange;
  byMonth: boolean;
  periodName: string;
  version: number;
  categories: Category[];
  catById: Map<string, Category>;
  onClose: () => void;
  onOpenCategory: (id: string) => void;
  onChanged: () => void;
}) {
  const stacked = useStacked();
  const { entries, accounts, error, retry } = useCategoryEntries(item.categoryId, range, version);
  const [picked, setPicked] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [detail, setDetail] = useState<Transaction | null>(null);
  const bars = useMemo(() => entryBars(entries ?? [], range, byMonth), [entries, range, byMonth]);
  const top = Math.max(1, ...bars.map((b) => b.totalMinor));
  const rows = useMemo(
    () => (entries ?? []).filter((tx) => !picked || barKey(tx.date, byMonth) === picked),
    [entries, picked, byMonth]
  );
  const color = reportColor(item.color);
  const diff = previousMinor == null ? null : roundedMinor(item.totalMinor) - roundedMinor(previousMinor);
  const budgetLeft = budget ? budget.limitMinor - budget.spentMinor : null;
  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? '—';
  const categoryName = (id: string | null) => (id ? catById.get(id)?.name : undefined) ?? '—';
  const barName = (key: string) => (byMonth ? longMonth(`${key}-01`) : weekdayDayMonth(key));
  const shareOf = spentMinor > 0 ? Math.min(100, Math.round((100 * item.totalMinor) / spentMinor)) : null;

  return (
    <View style={s.card} testID="category-panel">
      <View style={s.head}>
        <CategoryIcon name={catById.get(item.categoryId)?.icon ?? 'tag'} color={item.color} />
        <Text style={s.name} numberOfLines={2} accessibilityRole="header">
          {item.name}
        </Text>
        <Pressable
          onPress={onClose}
          hitSlop={8}
          style={withPressed(s.close)}
          accessibilityRole="button"
          accessibilityLabel={`Close ${item.name}`}
        >
          <Feather name="x" size={16} color={theme.colors.ink} />
        </Pressable>
      </View>
      <View style={[s.figures, stacked && s.figuresStacked]}>
        <Amount minor={roundedMinor(item.totalMinor)} sensitive={item.isSensitive} style={s.total} />
        <View style={[s.notes, stacked && s.notesStacked]}>
          {shareOf != null && <Text style={s.note}>{shareOf}% of spending</Text>}
          {diff != null && (
            <Text
              style={[
                s.change,
                { color: diff > 0 ? theme.colors.expenseText : theme.colors.incomeText },
                diff === 0 && { color: theme.colors.textMuted },
              ]}
            >
              {diff === 0
                ? `Same as ${against}`
                : `${money(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than ${against}`}
            </Text>
          )}
          {budgetLeft != null && (
            <Text style={[s.note, budgetLeft < 0 && { color: theme.colors.expenseText }]}>
              {budgetLeft < 0
                ? `${money(-budgetLeft)} over budget`
                : `${money(budgetLeft)} left of ${money(budget!.limitMinor)}`}
            </Text>
          )}
        </View>
      </View>

      <View style={s.bars}>
        {bars.map((bar) => {
          const height = bar.totalMinor > 0 ? Math.max(6, (BARS * bar.totalMinor) / top) : 3;
          const dim = bar.totalMinor <= 0 || (picked != null && picked !== bar.key);
          const mark = (
            <View
              style={[
                s.bar,
                {
                  height,
                  backgroundColor: dim ? theme.colors.inkHairline : color,
                  borderRadius: Math.min(4, height / 2),
                },
              ]}
            />
          );
          return bar.totalMinor > 0 ? (
            <Pressable
              key={bar.key}
              style={s.slot}
              onPress={() => {
                setPicked((key) => (key === bar.key ? null : bar.key));
                setOpenId(null);
                setShown(PAGE);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${barName(bar.key)}, ${money(bar.totalMinor)}`}
              accessibilityState={{ selected: picked === bar.key }}
            >
              {mark}
            </Pressable>
          ) : (
            <View key={bar.key} style={s.slot}>
              {mark}
            </View>
          );
        })}
      </View>
      <View style={s.axis}>
        <Text style={s.tick}>{byMonth ? shortMonth(range.start) : dayMonth(range.start)}</Text>
        <Text style={s.tick}>{byMonth ? shortMonth(range.end) : dayMonth(range.end)}</Text>
      </View>

      {picked && (
        <View style={s.picked}>
          <Text style={s.pickedText}>{barName(picked)}</Text>
          <Pressable
            onPress={() => {
              setPicked(null);
              setOpenId(null);
            }}
            style={withPressed(s.link)}
            accessibilityRole="button"
          >
            <Text style={s.linkText}>{byMonth ? 'Show every month' : 'Show every day'}</Text>
          </Pressable>
        </View>
      )}
      <View style={s.list}>
        {error ? (
          <ReportError title="Couldn’t load these entries" detail={error} action="Retry" onRetry={retry} />
        ) : !entries ? (
          <LoadingRows label="Loading entries" rows={3} />
        ) : (
          rows.slice(0, shown).map((tx, i) => {
            const cat = tx.categoryId ? catById.get(tx.categoryId) : undefined;
            const open = openId === tx.id;
            const part = item.totalMinor > 0 ? Math.min(1, Math.abs(spentBy(tx)) / item.totalMinor) : 0;
            return (
              <View key={tx.id} style={i > 0 && s.divided}>
                <TransactionRow
                  tx={tx}
                  cat={cat}
                  contextCategoryId={item.categoryId}
                  accountName={accountName}
                  categoryName={categoryName}
                  divider={false}
                  expanded={open}
                  onPress={() => setOpenId((id) => (id === tx.id ? null : tx.id))}
                />
                <Collapsible open={open}>
                  {() => (
                    <View style={s.more}>
                      {!tx.isRefund && (
                        <>
                          <View style={s.track}>
                            <View style={[s.fill, { width: `${100 * part}%`, backgroundColor: color }]} />
                          </View>
                          <Text style={s.note}>
                            {entries.length === 1
                              ? `The only ${item.name} entry in ${periodName}`
                              : `${Math.round(100 * part)}% of ${item.name} in ${periodName}`}
                          </Text>
                        </>
                      )}
                      <PrimaryButton title="Edit and more" compact onPress={() => setDetail(tx)} />
                    </View>
                  )}
                </Collapsible>
              </View>
            );
          })
        )}
      </View>
      {rows.length > shown && (
        <Pressable
          onPress={() => setShown((n) => n + PAGE)}
          style={withPressed([s.foot, s.divided])}
          accessibilityRole="button"
        >
          <Text style={s.linkText}>Show more</Text>
        </Pressable>
      )}
      <Pressable
        onPress={() => onOpenCategory(item.categoryId)}
        style={withPressed([s.foot, s.divided])}
        accessibilityRole="button"
      >
        <Text style={s.linkText}>Open {item.name} ›</Text>
      </Pressable>
      <TransactionDetailModal
        tx={detail}
        accounts={accounts}
        categories={categories}
        onClose={() => setDetail(null)}
        onEdit={(tx) => {
          setDetail(null);
          router.push(`/add-transaction?id=${tx.id}`);
        }}
        onChanged={() => {
          setDetail(null);
          onChanged();
        }}
      />
    </View>
  );
});

const s = themedStyles(() =>
  StyleSheet.create({
    card: {
      overflow: 'hidden',
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.home.surface,
    },
    head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingTop: 14 },
    name: { flex: 1, fontFamily: theme.font.bodyBold, fontSize: 17, color: theme.colors.textPrimary },
    close: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.control,
    },
    figures: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      paddingHorizontal: 14,
      paddingTop: 12,
    },
    figuresStacked: { flexDirection: 'column', alignItems: 'flex-start' },
    total: {
      fontFamily: theme.font.bodyBold,
      fontSize: 28,
      letterSpacing: -0.6,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    notes: { flexShrink: 1, alignItems: 'flex-end', gap: 2 },
    notesStacked: { alignItems: 'flex-start' },
    note: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    change: { fontFamily: theme.font.bodyMedium, fontSize: 12 },
    bars: { flexDirection: 'row', height: BARS + 28, paddingHorizontal: 14 },
    slot: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 1.4 },
    bar: { width: '100%', maxWidth: 28, alignSelf: 'center' },
    axis: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingTop: 6,
      paddingBottom: 12,
    },
    tick: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textMuted },
    picked: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      borderTopWidth: 1,
      borderTopColor: theme.colors.divider,
    },
    pickedText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    link: { minHeight: 44, justifyContent: 'center' },
    linkText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    list: { borderTopWidth: 1, borderTopColor: theme.colors.divider },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors.divider },
    more: { gap: 8, paddingLeft: 62, paddingRight: 14, paddingBottom: 14 },
    track: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: theme.colors.inkHairline },
    fill: { height: 6, borderRadius: 3 },
    foot: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  })
);
