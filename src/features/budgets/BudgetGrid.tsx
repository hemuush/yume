import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { Text } from '@/components/Text';
import { ScaleButton } from '@/components/ScaleButton';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { categorySentence } from '@/lib/categoryLabel';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/features/home/homeInk';
import type { BudgetProgress } from '@/db/budgets';
import { tileRows, type BudgetBoard } from './budgetForecast';
import { BudgetTile } from './BudgetTile';

/**
 * The month's budgets as one block of tiles: the ones over their limit or running low first and larger, each with
 * "Cover" when another budget can help, then the rest three to a row. Larger text gets fewer tiles to a row.
 */
export function BudgetGrid({
  board,
  canCover,
  onOpen,
  onMore,
  onCover,
}: {
  board: Pick<BudgetBoard, 'watch' | 'ok'>;
  /** The budgets (by id) another one can cover. */
  canCover: ReadonlySet<string>;
  onOpen: (id: string) => void;
  onMore: (progress: BudgetProgress) => void;
  onCover: (id: string) => void;
}) {
  const stacked = useStacked();
  const { fontScale } = useWindowDimensions();
  const columns = fontScale > 1.6 ? 1 : stacked ? 2 : 3;
  const watch = board.watch.map((b) => b.progress);
  const ok = board.ok.map((b) => b.progress);
  const nameCounts = new Map<string, number>();
  for (const { categoryName } of [...watch, ...ok]) {
    const name = categoryName.toLowerCase();
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }
  const shared = (b: BudgetProgress) => (nameCounts.get(b.categoryName.toLowerCase()) ?? 0) > 1;
  // An odd one out takes the full width, so the block never has a hole in it.
  const watchRows = stacked
    ? watch.map((b) => [b])
    : [...(watch.length % 2 ? [[watch[0]]] : []), ...tileRows(watch.slice(watch.length % 2), 2)];
  return (
    <View style={styles.block}>
      {watchRows.map((row) => (
        <View key={row[0].budget.id} style={styles.row}>
          {row.map((b) => (
            <View key={b.budget.id} style={styles.slot}>
              <BudgetTile
                progress={b}
                big
                reserve={canCover.has(b.budget.id) ? 60 * Math.max(1, fontScale) : 0}
                showParent={shared(b)}
                onOpen={onOpen}
                onMore={onMore}
              />
              {canCover.has(b.budget.id) && (
                <ScaleButton
                  onPress={() => onCover(b.budget.id)}
                  style={styles.cover}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Cover ${categorySentence(b.categoryName, b.parentName)} from another budget`}
                >
                  <Text style={styles.coverText}>Cover</Text>
                </ScaleButton>
              )}
            </View>
          ))}
        </View>
      ))}
      {tileRows(ok, columns).map((row) => (
        <View key={row[0].budget.id} style={styles.row}>
          {row.map((b) => (
            <BudgetTile
              key={b.budget.id}
              progress={b}
              showParent={shared(b)}
              onOpen={onOpen}
              onMore={onMore}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    block: { gap: 3.5, marginHorizontal: SCREEN.gutter, marginTop: 8 },
    row: { flexDirection: 'row', gap: 3.5 },
    slot: { flex: 1, minWidth: 0, flexDirection: 'row' },
    cover: {
      position: 'absolute',
      bottom: 7,
      right: 7,
      minHeight: 28,
      justifyContent: 'center',
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.glass,
    },
    coverText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: homeInk.link },
  })
);
