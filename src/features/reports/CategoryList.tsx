import { reportColor } from '@/lib/categoryTone';
import { View, Pressable, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { CategoryIcon } from '@/components/CategoryIcon';
import { ShareRing } from './ShareRing';
import { SpendGroups } from './SpendGroups';
import { isFixedCategoryName } from '@/lib/fixedCategory';
import { useStacked } from '@/hooks/useStacked';
import { CategoryBar } from './CategoryBar';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { ModalSheet } from '@/components/ModalSheet';
import type { CategoryBreakdownItem } from '@/db/reports';
import { formatPctChange } from '@/lib/format';
import { allocateRoundedMinor, roundedMinor } from '@/lib/round';
import { theme } from '@/constants/theme';
import { GrowFill } from '@/components/GrowFill';
import { styles } from './reports.styles';
import { softTint } from '@/components/softTint';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';

const COLLAPSED_COUNT = 5;
const DELTA_MIN_PCT = 10;

/** Aligned category/account rows; details open in one sheet without dimming the report. */
export function CategoryList({
  heading,
  breakdown,
  spentMinor,
  deltas,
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
  heading?: React.ReactNode;
  breakdown: CategoryBreakdownItem[];
  spentMinor: number;
  deltas: Map<string, number | null>;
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
  /** Spending by category: bills apart from everyday spending, with one bar between the two in place of the ring. */
  grouped?: boolean;
}) {
  const { accent } = useAccent();
  const stacked = useStacked();
  const shown = expanded ? breakdown : breakdown.slice(0, COLLAPSED_COUNT);
  const rounded = allocateRoundedMinor(
    breakdown.map((row) => row.totalMinor),
    spentMinor
  );
  const selected = breakdown.find((row) => row.categoryId === selectedId);
  const groupLabel = splitCaption ? 'accounts' : 'categories';
  const close = () => {
    if (selected) onSelect(selected);
  };
  const bills = grouped ? breakdown.filter((row) => isFixedCategoryName(row.name)) : [];
  const everyday = grouped ? breakdown.filter((row) => !isFixedCategoryName(row.name)) : [];
  const list = grouped ? (
    <SpendGroups
      heading={heading}
      bills={bills}
      everyday={everyday}
      amounts={new Map(breakdown.map((row, i) => [row.categoryId, rounded[i]]))}
      changes={changes}
      expanded={expanded}
      onToggleExpanded={onToggleExpanded}
      selectedId={selectedId}
      onSelect={onSelect}
      iconOf={iconOf}
    />
  ) : (
    <View style={styles.catCard}>
      <View style={stacked ? { gap: 8 } : { flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={!stacked && { flex: 1 }}>{heading}</View>
        {stacked ? (
          <CategoryBar breakdown={breakdown} selectedId={selectedId} />
        ) : (
          <ShareRing diameter={104} rows={breakdown} selected={selected} onSelect={onSelect} />
        )}
      </View>
      {shown.map((row, i) => {
        const color = reportColor(row.color);
        const delta = deltas.get(row.categoryId);
        const share = spentMinor > 0 ? Math.max(0, Math.min(100, (row.totalMinor / spentMinor) * 100)) : 0;

        return (
          <Pressable
            key={row.categoryId}
            onPress={() => onSelect(row)}
            style={withPressedTint(accent, [
              styles.catRow,
              selectedId === row.categoryId && { backgroundColor: theme.colors.home.selected },
            ])}
            accessibilityRole="button"
            accessibilityLabel={`${row.name}. Open breakdown`}
            accessibilityState={{ selected: selectedId === row.categoryId }}
          >
            <CategoryIcon
              name={iconOf?.(row.categoryId) ?? (splitCaption ? 'wallet-outline' : 'tag')}
              color={row.color}
              size={15}
              square={32}
              round
            />
            <View style={styles.catMain}>
              <View style={styles.catTop}>
                <Text style={styles.catName} numberOfLines={stacked ? 2 : 1}>
                  {row.name}
                </Text>
                <Amount
                  minor={rounded[i]}
                  sensitive={row.isSensitive}
                  style={styles.catAmt}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                />
              </View>
              <View style={styles.catStats}>
                <View style={styles.catTrack}>
                  <GrowFill
                    animKey={`reports:${kind}:${splitCaption ? 'account' : 'category'}:${row.categoryId}`}
                    pct={share}
                    style={{ height: '100%', borderRadius: 4, backgroundColor: color }}
                  />
                </View>
                <Text style={styles.stripSub}>{share > 0 && share < 1 ? '<1' : Math.round(share)}%</Text>
                {delta != null && Math.abs(delta) >= DELTA_MIN_PCT && (
                  <Text
                    style={[
                      styles.catDelta,
                      {
                        color:
                          delta > 0 === (kind === 'expense')
                            ? theme.colors.expenseText
                            : theme.colors.incomeText,
                      },
                    ]}
                  >
                    {delta > 0 ? '↑ ' : '↓ '}
                    {changes?.has(row.categoryId) ? (
                      <Amount
                        minor={roundedMinor(Math.abs(changes.get(row.categoryId)!))}
                        sensitive={row.isSensitive}
                      />
                    ) : (
                      formatPctChange(delta)
                    )}
                  </Text>
                )}
              </View>
            </View>
            <Feather name="chevron-right" size={14} color={theme.colors.textMuted} />
          </Pressable>
        );
      })}
      {breakdown.length > COLLAPSED_COUNT && (
        <Pressable
          onPress={onToggleExpanded}
          accessibilityState={{ expanded }}
          style={withPressedTint(accent, styles.catMore)}
          accessibilityRole="button"
          accessibilityLabel={
            expanded
              ? `Show fewer ${groupLabel}`
              : `Show ${breakdown.length - COLLAPSED_COUNT} more ${groupLabel}`
          }
        >
          <Text style={styles.catMoreText}>{expanded ? 'Show less' : `View all ${breakdown.length}`}</Text>
          <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={theme.colors.textMuted} />
        </Pressable>
      )}
    </View>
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
              <CategoryIcon name={iconOf?.(selected.categoryId) ?? 'tag'} color={selected.color} />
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
                <ActivityIndicator
                  accessibilityLabel="Loading breakdown"
                  color={theme.colors.ink}
                  style={styles.catSplitLoading}
                />
              ) : (
                <View>
                  <Text style={styles.breakdownHeading}>By subcategory</Text>
                  {splitCaption && <Text style={styles.catSplitCaption}>{splitCaption}</Text>}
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
