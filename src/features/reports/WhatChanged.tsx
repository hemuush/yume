import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Text } from '@/components/Text';
import { CategoryIcon } from '@/components/CategoryIcon';
import { SECTION_GAP } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import type { CategoryBreakdownItem } from '@/db/reports';
import { reportMoney as money } from './reportMoney';
import { styles as shared } from './reports.styles';
import type { BudgetCover } from './reportsInsights';
import type { BudgetRowLine } from './useReportsData';

/** The categories that moved most from the period before; a row opens its category. */
export const WhatChanged = memo(function WhatChanged({
  changes,
  against,
  iconOf,
  onOpen,
}: {
  changes: { category: CategoryBreakdownItem; diffMinor: number }[];
  against: string;
  iconOf: (id: string) => string | undefined;
  onOpen: (id: string) => void;
}) {
  const { accent } = useAccent();
  if (changes.length === 0) return null;
  return (
    <View style={s.block}>
      <View style={shared.storyHead}>
        <Text style={shared.blockTitle} accessibilityRole="header">
          What changed
        </Text>
        <Text style={s.against}>against {against}</Text>
      </View>
      <View style={s.card}>
        {changes.map(({ category, diffMinor }, i) => {
          const move = `${money(Math.abs(diffMinor))} ${diffMinor > 0 ? 'more' : 'less'}`;
          return (
            <Pressable
              key={category.categoryId}
              onPress={() => onOpen(category.categoryId)}
              style={withPressedTint(accent, [s.row, i > 0 && s.divided])}
              accessibilityRole="button"
              accessibilityLabel={`${category.name}, ${move}. Open category`}
            >
              <CategoryIcon
                name={iconOf(category.categoryId) ?? 'tag'}
                color={category.color}
                size={14}
                square={30}
              />
              <Text style={s.name} numberOfLines={1}>
                {category.name}
              </Text>
              <Text
                style={[
                  s.move,
                  { color: diffMinor > 0 ? theme.colors.expenseText : theme.colors.incomeText },
                ]}
              >
                {move}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

/** This period's budgets in one line, which opens them. */
export function BudgetsLine({ budget, rows }: { budget: BudgetCover; rows: BudgetRowLine[] }) {
  const over = rows.filter((b) => b.spentMinor > b.limitMinor).map((b) => b.name);
  return (
    <Pressable
      onPress={() => router.push('/budgets')}
      style={withPressed(s.budgets)}
      accessibilityRole="button"
      accessibilityLabel="Open budgets"
    >
      <Text style={s.budgetsText}>
        Budgets: {money(budget.spentMinor)} of {money(budget.limitMinor)}
        {over.length > 0 ? ` · over: ${over.join(', ')}` : ''} ›
      </Text>
    </Pressable>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    block: { marginTop: SECTION_GAP.top },
    against: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    card: {
      overflow: 'hidden',
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.home.surface,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 14 },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors.divider },
    name: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    move: { fontFamily: theme.font.bodyMedium, fontSize: 15, fontVariant: ['tabular-nums'] },
    budgets: { minHeight: 48, marginTop: 8, alignItems: 'center', justifyContent: 'center' },
    budgetsText: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
  })
);
