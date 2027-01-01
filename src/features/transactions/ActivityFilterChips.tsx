import { ChoiceRow } from '@/components/ChoiceRow';
import { useRef } from 'react';
import { View, Pressable, ScrollView, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { HeaderIconButton } from '@/components/AppHeader';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GLYPH } from '@/components/rowMetrics';
import { theme } from '@/constants/theme';
import type { SearchTotals } from '@/db/ledger';
import { formatMoney } from '@/lib/money';
import type { ActivityType } from './activityFilter';
import { CardRowsSkeleton } from '@/components/ListSkeleton';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { styles } from './transactions.styles';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { useStacked } from '@/hooks/useStacked';

/** Chips are drawn 40 tall; this keeps their touch area 48. */
const CHIP_SLOP = { top: 4, bottom: 4 } as const;

// The one-tap type choices above the list — the same `filterType` the filter
// sheet sets, just without opening it.
// Investments are one of the types too, but a rare one: they live in the filter sheet, not on this row.
const TYPE_CHIPS: { label: string; value: ActivityType }[] = [
  { label: 'All', value: 'all' },
  { label: 'Spent', value: 'expense' },
  { label: 'Income', value: 'income' },
  { label: 'Transfers', value: 'transfer' },
];

/**
 * Activity's filter row: the Filters button, the one-tap type choices (the sheet's `filterType`), then a
 * removable chip per picked category/account/label, and Clear all last. Only the type choices form the radio
 * group.
 */
export function ActivityFilterChips({
  filterType,
  onFilterType,
  categoryIds,
  accountIds,
  expenseLabel,
  categoryName,
  accountName,
  onRemoveCategory,
  onRemoveAccount,
  onRemoveLabel,
  onClearAll,
  onOpenFilters,
  filterCount = 0,
}: {
  filterType: ActivityType;
  onFilterType: (type: ActivityType) => void;
  categoryIds: string[];
  accountIds: string[];
  /** An expense label picked in the filter sheet; it is a chip like the categories and accounts. */
  expenseLabel?: string;
  categoryName: (id: string) => string;
  accountName: (id: string) => string;
  onRemoveCategory: (id: string) => void;
  onRemoveAccount: (id: string) => void;
  onRemoveLabel?: () => void;
  onClearAll: () => void;
  onOpenFilters?: () => void;
  filterCount?: number;
}) {
  const hasDetailFilters = categoryIds.length > 0 || accountIds.length > 0 || !!expenseLabel;
  const { accent } = useAccent();
  const wrapTabs = useStacked();
  const { width } = useWindowDimensions();
  const scroller = useRef<ScrollViewInstance>(null);
  const viewportWidth = useRef(0);
  // Investments are picked in the sheet, so their chip shows only while that is the type in use: otherwise
  // the row would show no choice at all (not even All) on a filtered list.
  const chips =
    filterType === 'invest' ? [...TYPE_CHIPS, { label: 'Invest', value: 'invest' as const }] : TYPE_CHIPS;
  const pills = (
    <ChoiceRow
      options={chips}
      value={filterType}
      onChange={onFilterType}
      label="Entry type"
      describe={(name) => `Show ${name.toLowerCase()}`}
      intrinsic
      fill
      wrap={wrapTabs}
      style={wrapTabs ? styles.pillWrap : styles.typeTray}
    />
  );
  // Filters and the one-tap types keep their row; what has been picked goes on a row of its own under it, so the types
  // stay where the thumb found them. At large text the types wrap instead of scrolling.
  const pickedChips = hasDetailFilters && (
    <>
      {categoryIds.map((id) => (
        <Pressable
          key={id}
          onPress={() => onRemoveCategory(id)}
          hitSlop={CHIP_SLOP}
          style={withPressedTint(accent, styles.chip)}
          accessibilityRole="button"
          accessibilityLabel={`Remove the ${categoryName(id)} filter`}
        >
          <Text style={styles.chipText}>{categoryName(id)}</Text>
          <Feather name="x" size={13} color={theme.colors.onPicked} />
        </Pressable>
      ))}
      {accountIds.map((id) => (
        <Pressable
          key={id}
          onPress={() => onRemoveAccount(id)}
          hitSlop={CHIP_SLOP}
          style={withPressedTint(accent, styles.chip)}
          accessibilityRole="button"
          accessibilityLabel={`Remove the ${accountName(id)} filter`}
        >
          <Feather name="credit-card" size={13} color={theme.colors.onPicked} />
          <Text style={styles.chipText}>{accountName(id)}</Text>
          <Feather name="x" size={13} color={theme.colors.onPicked} />
        </Pressable>
      ))}
      {!!expenseLabel && (
        <Pressable
          onPress={onRemoveLabel}
          hitSlop={CHIP_SLOP}
          style={withPressedTint(accent, styles.chip)}
          accessibilityRole="button"
          accessibilityLabel={`Remove the ${expenseLabel} label filter`}
        >
          <Text style={styles.chipText}>Label: {expenseLabel}</Text>
          <Feather name="x" size={13} color={theme.colors.onPicked} />
        </Pressable>
      )}
    </>
  );
  const clearAll = hasDetailFilters && (
    <Pressable
      onPress={onClearAll}
      hitSlop={CHIP_SLOP}
      style={withPressedTint(accent, [styles.chip, styles.clearChip])}
      accessibilityRole="button"
      accessibilityLabel="Clear all Activity filters"
    >
      <Text style={styles.clearChipText}>Clear all</Text>
    </Pressable>
  );
  const filterButton = onOpenFilters && (
    <HeaderIconButton
      icon="sliders"
      onPress={onOpenFilters}
      label={filterCount > 0 ? `Filters, ${filterCount} on` : 'Filters'}
      count={filterCount}
    />
  );
  return (
    <>
      <View style={styles.typeFilterRow}>
        {filterButton && <View style={styles.filterButton}>{filterButton}</View>}
        {wrapTabs ? (
          pills
        ) : (
          <ScrollView
            ref={scroller}
            horizontal
            onLayout={(event) => {
              viewportWidth.current = event.nativeEvent.layout.width;
            }}
            onContentSizeChange={(contentWidth) => {
              if (contentWidth <= (viewportWidth.current || width))
                scroller.current?.scrollTo({ x: 0, animated: false });
            }}
            contentContainerStyle={styles.typeScrollContent}
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {pills}
          </ScrollView>
        )}
      </View>
      {hasDetailFilters && (
        <View style={styles.appliedFilters}>
          {pickedChips}
          {clearAll}
        </View>
      )}
      <View style={styles.filterGap} />
    </>
  );
}

/** What search says before results: type more, searching…, or no matches. Nothing once there are results. */
export function SearchStatus({
  query,
  minChars,
  loading,
  resultCount,
  failed = false,
  capped = false,
  limit,
  totals,
  onRetry,
  suggestions = [],
  recent = [],
  onPick,
  onClearRecent,
}: {
  query: string;
  minChars: number;
  loading: boolean;
  resultCount: number;
  failed?: boolean;
  /** More entries matched than the list shows. */
  capped?: boolean;
  /** How many the list holds, named when it is capped. */
  limit?: number;
  /** Everything that matched, not only what the list holds. */
  totals?: SearchTotals | null;
  onRetry?: () => void;
  /** Things to try, from the user's own entries (a category, an amount, a day). */
  suggestions?: string[];
  /** Past searches, newest first. */
  recent?: string[];
  onPick?: (query: string) => void;
  onClearRecent?: () => void;
}) {
  if (query.length < minChars) {
    return (
      <View style={styles.searchEmpty}>
        <Text style={styles.searchEmptyTitle}>Search everything</Text>
        <Text style={styles.searchEmptySub}>
          Labels, notes, categories, accounts, friends, amounts and dates.
        </Text>
        {suggestions.length > 0 && (
          <View style={styles.searchSuggest}>
            {suggestions.map((s) => (
              <Pressable
                key={s}
                onPress={() => onPick?.(s)}
                hitSlop={CHIP_SLOP}
                style={withPressed(styles.searchSuggestChip)}
                accessibilityRole="button"
                accessibilityLabel={`Search for ${s}`}
              >
                <Text style={styles.searchSuggestText}>{s}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {recent.length > 0 && (
          <View style={styles.recentWrap}>
            <View style={styles.recentHead}>
              <Text style={styles.recentLabel}>Recent</Text>
              {onClearRecent && (
                <Pressable
                  onPress={onClearRecent}
                  style={withPressed(styles.searchClear)}
                  accessibilityRole="button"
                  accessibilityLabel="Clear recent searches"
                >
                  <Text style={styles.recentClear}>Clear</Text>
                </Pressable>
              )}
            </View>
            <View style={styles.recentCard}>
              {recent.map((q, i) => (
                <View key={q}>
                  {i > 0 && <View style={styles.recentDivider} />}
                  <Pressable
                    onPress={() => onPick?.(q)}
                    style={withPressed(styles.recentRow)}
                    accessibilityRole="button"
                    accessibilityLabel={`Search again for ${q}`}
                  >
                    <IconBadge>
                      <Feather name="clock" size={ROW_GLYPH} color={badgeInk()} />
                    </IconBadge>
                    <Text style={styles.recentText}>{q}</Text>
                    <Feather name="arrow-up-left" size={15} color={theme.colors.textMuted} />
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        )}
      </View>
    );
  }
  if (loading) {
    return <CardRowsSkeleton rows={5} subtitle label="Searching" />;
  }
  if (failed) {
    return (
      <EmptyState scene="search" title="Couldn’t search" subtitle="Your entries are safe. Try again.">
        <PrimaryButton title="Retry" variant="secondary" onPress={onRetry} />
      </EmptyState>
    );
  }
  if (resultCount === 0) {
    return (
      <EmptyState
        scene="search"
        title={`No matches for “${query}”`}
        subtitle="Try a shorter word or check the spelling."
      >
        {onPick && <PrimaryButton title="Clear search" variant="secondary" onPress={() => onPick('')} />}
      </EmptyState>
    );
  }
  // With results: how many and what they add up to, so the list below is not a guess. A capped list says it is the
  // newest ones; "Show more" under it brings the rest.
  const sums = totals && searchSums(totals);
  return (
    <View>
      <Text style={styles.searchCount} accessibilityLiveRegion="polite">
        {capped
          ? totals
            ? `Newest ${resultCount} of ${totals.count} matches`
            : `Newest ${limit ?? resultCount} matches. Add a word to narrow it.`
          : `${resultCount} ${resultCount === 1 ? 'match' : 'matches'}`}
      </Text>
      {!!sums && <Text style={styles.searchSums}>{sums}</Text>}
    </View>
  );
}

/** "₹12,340 spent · ₹500 received": what all the matches add up to, and whether some are not counted in it. */
function searchSums({ spentMinor, receivedMinor, movedMinor, leftOut }: SearchTotals): string {
  return [
    // Refunds alone can bring spending below zero: that money came back.
    spentMinor > 0 && `${formatMoney(spentMinor)} spent`,
    spentMinor < 0 && `${formatMoney(-spentMinor)} refunded`,
    receivedMinor > 0 && `${formatMoney(receivedMinor)} received`,
    movedMinor > 0 && `${formatMoney(movedMinor)} moved`,
    leftOut > 0 && `${leftOut} not counted`,
  ]
    .filter(Boolean)
    .join(' · ');
}
