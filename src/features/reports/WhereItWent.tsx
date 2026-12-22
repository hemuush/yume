import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Collapsible } from '@/components/Collapsible';
import { GrowFill } from '@/components/GrowFill';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import type { CategoryBreakdownItem } from '@/db/reports';
import { reportColor } from '@/lib/categoryTone';
import { formatMoneyDisplay } from '@/lib/money';
import { allocateRoundedMinor, roundedMinor } from '@/lib/round';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { styles as shared } from './reports.styles';
import type { BudgetCover } from './reportsInsights';
import type { BudgetRowLine } from './useReportsData';

const SHOWN = 5;
const money = (minor: number) => formatMoneyDisplay(roundedMinor(minor));

/**
 * The period's spending by category: one bar of colours over the biggest rows. A row says when its category has a
 * budget, and tapping a colour marks its row. A row opens the category's own page.
 */
export function WhereItWent({
  categories,
  budget,
  budgetRows,
  iconOf,
  onOpen,
  onBreakdown,
}: {
  categories: CategoryBreakdownItem[];
  budget: BudgetCover | null;
  budgetRows: BudgetRowLine[];
  iconOf: (id: string) => string | undefined;
  onOpen: (id: string) => void;
  onBreakdown: () => void;
}) {
  const { accent } = useAccent();
  const [expanded, setExpanded] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const rows = categories.filter((c) => c.totalMinor > 0).sort((a, b) => b.totalMinor - a.totalMinor);
  if (rows.length === 0 && !budget) return null;
  // Whole rupees that add up to the total, as the Breakdown list's do.
  const amounts = allocateRoundedMinor(rows.map((c) => c.totalMinor));
  const total = rows.reduce((sum, c) => sum + c.totalMinor, 0);
  const limits = new Map(budgetRows.map((b) => [b.id, b]));
  const pickedAt = rows.findIndex((c) => c.categoryId === picked);
  const open = expanded || pickedAt >= SHOWN;
  // Every budget over its limit is named, including one on a subcategory, which has no row here.
  const over = budgetRows.filter((b) => b.spentMinor > b.limitMinor).map((b) => b.name);

  const row = (c: CategoryBreakdownItem, i: number) => {
    const limit = limits.get(c.categoryId);
    const left = limit ? limit.limitMinor - limit.spentMinor : null;
    const percent = Math.round((100 * c.totalMinor) / total);
    return (
      <Pressable
        key={c.categoryId}
        onPress={() => onOpen(c.categoryId)}
        style={withPressedTint(accent, [
          s.row,
          i > 0 && s.divided,
          picked === c.categoryId && { backgroundColor: theme.colors.home.selected },
        ])}
        accessibilityRole="button"
        accessibilityLabel={`${c.name}. Open category`}
      >
        <CategoryIcon name={iconOf(c.categoryId) ?? 'tag'} color={c.color} size={14} square={28} round />
        <View style={s.main}>
          <View style={s.top}>
            <View style={s.nameLine}>
              <Text style={s.name} numberOfLines={1}>
                {c.name}
              </Text>
              {left != null && (
                <View style={[s.chip, left < 0 && s.chipOver]}>
                  <Text style={[s.chipText, left < 0 && s.chipTextOver]}>
                    {left < 0 ? (
                      'Over budget'
                    ) : (
                      <>
                        <Amount minor={roundedMinor(left)} sensitive={c.isSensitive} /> left
                      </>
                    )}
                  </Text>
                </View>
              )}
            </View>
            <Amount minor={amounts[i]} sensitive={c.isSensitive} style={s.amount} />
          </View>
          <View style={s.track}>
            <GrowFill
              animKey={`overview:category:${c.categoryId}`}
              pct={(100 * c.totalMinor) / rows[0].totalMinor}
              style={{ height: 4, backgroundColor: reportColor(c.color) }}
            />
          </View>
          <Text style={s.sub}>{percent}% of spending</Text>
        </View>
        <Feather name="chevron-right" size={14} color={theme.colors.textMuted} />
      </Pressable>
    );
  };

  return (
    <View style={s.block}>
      <View style={shared.storyHead}>
        <Text style={shared.blockTitle} accessibilityRole="header">
          {rows.length ? 'Where it went' : 'Budgets'}
        </Text>
        {rows.length > 0 && (
          <Pressable
            onPress={onBreakdown}
            style={withPressed(s.headLink)}
            accessibilityRole="button"
            accessibilityLabel="Open breakdown"
          >
            <Text style={s.link}>Breakdown ›</Text>
          </Pressable>
        )}
      </View>
      {rows.length > 0 && (
        <View style={s.bar}>
          {rows.map((c) => (
            <Pressable
              key={c.categoryId}
              hitSlop={{ top: 14, bottom: 14 }}
              onPress={() => setPicked((id) => (id === c.categoryId ? null : c.categoryId))}
              accessibilityRole="button"
              accessibilityLabel={`Mark ${c.name}`}
              accessibilityState={{ selected: picked === c.categoryId }}
              style={[
                s.segment,
                { flexGrow: c.totalMinor, backgroundColor: reportColor(c.color) },
                picked != null && picked !== c.categoryId && s.faded,
              ]}
            />
          ))}
        </View>
      )}
      <View style={s.card}>
        {rows.slice(0, SHOWN).map(row)}
        <Collapsible open={open}>
          {() => <View>{rows.slice(SHOWN).map((c, i) => row(c, i + SHOWN))}</View>}
        </Collapsible>
        {rows.length > SHOWN && (
          <Pressable
            onPress={() => {
              setExpanded(!open);
              setPicked(null);
            }}
            style={withPressed([s.foot, s.divided])}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
          >
            <Text style={s.link}>{open ? 'Show fewer' : `View all ${rows.length}`}</Text>
          </Pressable>
        )}
        {budget && (
          <Pressable
            onPress={() => router.push('/budgets')}
            style={withPressed([s.foot, rows.length > 0 && s.divided])}
            accessibilityRole="button"
            accessibilityLabel="Open budgets"
          >
            <Text style={s.budgets}>
              Budgets: {money(budget.spentMinor)} of {money(budget.limitMinor)}
              {over.length > 0 ? ` · over: ${over.join(', ')}` : ''} ›
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    block: { marginBottom: 10 },
    headLink: { minHeight: 44, justifyContent: 'center' },
    link: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    bar: { flexDirection: 'row', gap: 2, height: 10, marginBottom: 8 },
    segment: {
      flexBasis: 0,
      minWidth: 4,
      height: 10,
      borderRadius: 3,
      // Keeps the palest category colours readable, as on the Breakdown bar.
      boxShadow: `inset 0px 0px 0px 1px ${theme.colors.inkHairline}`,
    },
    faded: { opacity: 0.3 },
    card: {
      paddingHorizontal: 12,
      overflow: 'hidden',
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.home.surface,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingVertical: 7 },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors.divider },
    main: { flex: 1, minWidth: 0, gap: 4 },
    top: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 },
    name: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 14, color: theme.colors.textPrimary },
    chip: { borderRadius: theme.radius.pill, paddingHorizontal: 7, backgroundColor: theme.colors.tray },
    chipOver: { backgroundColor: theme.colors.expenseTint },
    chipText: { fontFamily: theme.font.bodyMedium, fontSize: 11, color: theme.colors.textSecondary },
    chipTextOver: { color: theme.colors.expenseText },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 14,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    track: { height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: theme.colors.inkHairline },
    sub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    foot: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
    budgets: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
  })
);
