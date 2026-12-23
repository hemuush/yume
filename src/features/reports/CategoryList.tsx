import { reportColor } from '@/lib/categoryTone';
import { View, Pressable } from 'react-native';
import { CategoryIcon } from '@/components/CategoryIcon';
import { SpendGroups } from './SpendGroups';
import { isFixedCategoryName } from '@/lib/fixedCategory';
import { Text } from '@/components/Text';
import { LoadingRows } from '@/components/ListSkeleton';
import { Amount } from '@/components/Amount';
import { ModalSheet } from '@/components/ModalSheet';
import type { CategoryBreakdownItem } from '@/db/reports';
import { allocateRoundedMinor, roundedMinor } from '@/lib/round';
import { styles } from './reports.styles';
import { softTint } from '@/components/softTint';
import { withPressed } from '@/lib/pressed';

/** Aligned category/account rows; details open in one sheet without dimming the report. */
export function CategoryList({
  breakdown,
  spentMinor,
  changes,
  expanded,
  onToggleExpanded,
  selectedId,
  onSelect,
  split,
  splitCaption,
  onOpen,
  kind = 'expense',
  iconOf,
  splitError,
  onRetrySplit,
  grouped = false,
}: {
  breakdown: CategoryBreakdownItem[];
  spentMinor: number;
  changes?: Map<string, number>;
  expanded: boolean;
  onToggleExpanded: () => void;
  selectedId: string | null;
  onSelect: (row: CategoryBreakdownItem) => void;
  split: CategoryBreakdownItem[] | null;
  splitCaption?: string;
  onOpen?: (row: CategoryBreakdownItem) => void;
  kind?: 'expense' | 'income';
  iconOf?: (id: string) => string | undefined;
  splitError?: string;
  onRetrySplit?: () => void;
  /** Spending by category: bills apart from everyday spending, as two lists. */
  grouped?: boolean;
}) {
  const rounded = allocateRoundedMinor(
    breakdown.map((row) => row.totalMinor),
    spentMinor
  );
  const selected = breakdown.find((row) => row.categoryId === selectedId);
  const close = () => {
    if (selected) onSelect(selected);
  };
  const bills = grouped ? breakdown.filter((row) => isFixedCategoryName(row.name)) : [];
  const everyday = grouped ? breakdown.filter((row) => !isFixedCategoryName(row.name)) : [];
  const list = (
    <SpendGroups
      bills={bills}
      everyday={grouped ? everyday : breakdown}
      single={grouped ? undefined : splitCaption ? 'Accounts' : 'Sources'}
      fallbackIcon={splitCaption ? 'wallet-outline' : 'tag'}
      amounts={new Map(breakdown.map((row, i) => [row.categoryId, rounded[i]]))}
      changes={changes}
      expanded={expanded}
      onToggleExpanded={onToggleExpanded}
      selectedId={selectedId}
      onSelect={onSelect}
      iconOf={iconOf}
    />
  );
  return (
    <>
      {list}
      <ModalSheet
        visible={!!selected}
        onClose={close}
        title={selected?.name}
        subtitle={kind === 'income' ? 'Income breakdown' : 'Spending breakdown'}
      >
        {selected && (
          <>
            <View style={[styles.breakdownSummary, { backgroundColor: softTint(selected.color, 0.14) }]}>
              <CategoryIcon
                name={iconOf?.(selected.categoryId) ?? (splitCaption ? 'wallet-outline' : 'tag')}
                color={selected.color}
              />
              <View style={styles.catMain}>
                <Text style={styles.catSplitCaption}>
                  {kind === 'income' ? 'Total income' : 'Total spending'}
                </Text>
                <Amount
                  minor={rounded[breakdown.indexOf(selected)]}
                  sensitive={selected.isSensitive}
                  style={styles.breakdownAmount}
                />
              </View>
            </View>
            {splitError ? (
              <View style={styles.tidyNudge}>
                <Text style={styles.errTitle}>Couldn’t load this breakdown</Text>
                <Text style={styles.errDetail}>{splitError}</Text>
                <Pressable
                  onPress={onRetrySplit}
                  accessibilityRole="button"
                  style={withPressed(styles.catLink)}
                >
                  <Text style={styles.catLinkText}>Retry breakdown</Text>
                </Pressable>
              </View>
            ) : (
              selected.hasSubcategories &&
              (split === null ? (
                <LoadingRows label="Loading breakdown" rows={2} />
              ) : (
                <View>
                  <Text style={styles.breakdownHeading}>{splitCaption ?? 'By subcategory'}</Text>
                  {split.map((row) => (
                    <View key={row.categoryId} style={styles.catSplitRow}>
                      <View style={[styles.catDot, { backgroundColor: reportColor(row.color) }]} />
                      <Text style={styles.catSplitName}>{row.name}</Text>
                      <Text style={styles.catPct}>
                        {selected.totalMinor > 0
                          ? Math.round((row.totalMinor / selected.totalMinor) * 100)
                          : 0}
                        %
                      </Text>
                      <Amount
                        minor={roundedMinor(row.totalMinor)}
                        sensitive={row.isSensitive}
                        style={styles.catSplitAmt}
                      />
                    </View>
                  ))}
                </View>
              ))
            )}
            <View style={styles.catLinks}>
              {onOpen && (
                <Pressable
                  onPress={() => {
                    close();
                    onOpen(selected);
                  }}
                  accessibilityRole="link"
                  style={withPressed(styles.catLink)}
                >
                  <Text style={styles.catLinkText}>Open {selected.name} ›</Text>
                </Pressable>
              )}
            </View>
          </>
        )}
      </ModalSheet>
    </>
  );
}
