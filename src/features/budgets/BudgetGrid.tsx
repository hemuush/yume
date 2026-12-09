import { useMemo, useState } from 'react';
import { View, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { SheetTabs } from '@/components/SheetTabs';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { budgetPace } from '@/lib/pace';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';
import type { BudgetProgress } from '@/db/budgets';
import { BudgetTile } from './BudgetTile';
import { useToday } from './useToday';

type Filter = 'all' | 'watch' | 'ok';
const GAP = 10;

/**
 * The month's budgets as a filter tray (All | Watch | On track) over a two-column grid of tiles, ending in a dashed
 * "New budget" tile under All. "Watch" is what is over its limit or ahead of the even pace; one column when the
 * phone is narrow or the text is large.
 */
export function BudgetGrid({
  budgets,
  onOpen,
  onMore,
  onAdd,
  addDisabled,
}: {
  budgets: BudgetProgress[];
  onOpen: (id: string) => void;
  onMore: (progress: BudgetProgress) => void;
  onAdd: () => void;
  addDisabled?: boolean;
}) {
  const { accent } = useAccent();
  const today = useToday();
  const stacked = useStacked();
  const { width } = useWindowDimensions();
  const [filter, setFilter] = useState<Filter>('all');
  const { watch, ok } = useMemo(() => {
    const watchIds = new Set<string>();
    for (const b of budgets) {
      const current = b.budget.periodMonth === today.slice(0, 7);
      if (b.overBudget || (current && budgetPace(b.percentUsed / 100, today).state === 'ahead'))
        watchIds.add(b.budget.id);
    }
    return {
      watch: budgets.filter((b) => watchIds.has(b.budget.id)),
      ok: budgets.filter((b) => !watchIds.has(b.budget.id)),
    };
  }, [budgets, today]);
  const active =
    filter === 'watch' && watch.length === 0 ? 'all' : filter === 'ok' && ok.length === 0 ? 'all' : filter;
  const shown = active === 'watch' ? watch : active === 'ok' ? ok : budgets;
  const tileWidth = stacked ? width - SCREEN.gutter * 2 : Math.floor((width - SCREEN.gutter * 2 - GAP) / 2);
  return (
    <View>
      <View style={styles.tray}>
        <SheetTabs
          ledgerStyle
          options={[
            { label: `All ${budgets.length}`, value: 'all' },
            { label: `Watch ${watch.length}`, value: 'watch' },
            { label: `On track ${ok.length}`, value: 'ok' },
          ]}
          value={active}
          onChange={setFilter}
        />
      </View>
      <View style={styles.grid}>
        {shown.map((progress) => (
          <BudgetTile
            key={progress.budget.id}
            progress={progress}
            width={tileWidth}
            onOpen={onOpen}
            onMore={onMore}
          />
        ))}
        {active === 'all' && (
          <Pressable
            onPress={onAdd}
            disabled={addDisabled}
            style={withPressedTint(accent, [styles.newTile, { width: tileWidth }])}
            accessibilityRole="button"
            accessibilityLabel="New budget"
          >
            <Feather name="plus" size={22} color={theme.colors.action} />
            <Text style={styles.newText}>New budget</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    tray: { marginHorizontal: SCREEN.gutter, marginTop: 12 },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: GAP,
      marginHorizontal: SCREEN.gutter,
      marginTop: 10,
    },
    newTile: {
      minHeight: 112,
      borderRadius: 22,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: theme.colors.home.edge,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    newText: { fontFamily: theme.font.bodyBold, fontSize: 13.5, color: theme.colors.action },
  })
);
