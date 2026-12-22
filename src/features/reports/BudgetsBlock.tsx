import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { CategoryIcon } from '@/components/CategoryIcon';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { withPressed } from '@/lib/pressed';
import { styles as shared } from './reports.styles';
import type { BudgetCover } from './reportsInsights';
import type { BudgetRowLine } from './useReportsData';

const SHOWN = 3;
const money = (minor: number) => formatMoneyDisplay(roundedMinor(minor));

/** The month's budgets, the most pressing first (the order they are read in). */
export function BudgetsBlock({ budget, rows }: { budget: BudgetCover; rows: BudgetRowLine[] }) {
  const [open, setOpen] = useState(false);
  if (rows.length === 0) return null;
  const shown = open ? rows : rows.slice(0, SHOWN);
  return (
    <View style={s.block}>
      <View style={shared.storyHead}>
        <Text style={shared.blockTitle} accessibilityRole="header">
          Budgets
        </Text>
        <Text style={shared.storyPos}>{`${money(budget.spentMinor)} of ${money(budget.limitMinor)}`}</Text>
      </View>
      <View style={s.card}>
        {shown.map((b, i) => {
          const over = b.spentMinor > b.limitMinor;
          const used = b.limitMinor > 0 ? Math.max(0, Math.min(1, b.spentMinor / b.limitMinor)) : 1;
          const figures = `${money(b.spentMinor)} of ${money(b.limitMinor)}`;
          return (
            <View
              key={b.id}
              style={[s.row, i > 0 && s.divided]}
              accessible
              accessibilityLabel={`${b.name}, ${figures}${over ? ', over budget' : ''}`}
            >
              <CategoryIcon name={b.icon} color={b.color} size={15} square={32} round />
              <View style={s.body}>
                <View style={s.head}>
                  <Text style={s.name}>{b.name}</Text>
                  <Text style={over ? s.over : s.figures}>{figures}</Text>
                </View>
                <View style={s.track}>
                  <View
                    style={[
                      s.fill,
                      {
                        width: `${used * 100}%`,
                        backgroundColor: over ? theme.colors.expenseText : theme.colors.ink,
                      },
                    ]}
                  />
                </View>
              </View>
            </View>
          );
        })}
        {rows.length > SHOWN && (
          <Pressable
            onPress={() => setOpen((v) => !v)}
            style={withPressed([s.more, s.divided])}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
          >
            <Text style={s.link}>{open ? 'Show fewer' : `Show ${rows.length - SHOWN} more`}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    block: { marginBottom: 14 },
    card: {
      paddingHorizontal: 14,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.home.surface,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 62, paddingVertical: 10 },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors.divider },
    body: { flex: 1, minWidth: 0, gap: 6 },
    head: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
    name: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    figures: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textSecondary },
    over: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.expenseText },
    track: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: theme.colors.inkHairline },
    fill: { height: 6, borderRadius: 3 },
    more: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    link: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
  })
);
