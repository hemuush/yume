import { chartColor } from '@/lib/categoryTone';
import { View, Pressable, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { CategoryIcon } from '@/components/CategoryIcon';
import { ErrorBanner } from '@/components/ErrorBanner';
import { useStacked } from '@/hooks/useStacked';
import { CategoryBar } from './CategoryBar';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { ModalSheet } from '@/components/ModalSheet';
import type { CategoryBreakdownItem } from '@/db/reports';
import { sharePct } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { allocateRoundedMinor, roundedMinor } from '@/lib/round';
import { softTint } from '@/components/softTint';
import { theme } from '@/constants/theme';
import { styles } from './reports.styles';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { FoldChevron } from '@/components/FoldChevron';

/** Rows shown before "See all". */
export const COLLAPSED_COUNT = 5;

/** Aligned category/account rows; details open in one sheet without dimming the report. */
export function CategoryList({
  heading,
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
  renderDetail,
  comparedTo,
  splitError,
  onRetrySplit,
}: {
  heading?: React.ReactNode;
  breakdown: CategoryBreakdownItem[];
  spentMinor: number;
  /** Each row's change on the period before, in money; none when there is nothing to compare with. */
  changes: Map<string, { diffMinor: number; isNew: boolean }>;
  expanded: boolean;
  onToggleExpanded: () => void;
  selectedId: string | null;
  onSelect: (row: CategoryBreakdownItem) => void;
  split: CategoryBreakdownItem[] | null;
  splitCaption?: string;
  onOpen?: (row: CategoryBreakdownItem) => void;
  kind?: 'expense' | 'income';
  iconOf?: (id: string) => string | undefined;
  /** More about the picked row, under its split in the sheet. */
  renderDetail?: (row: CategoryBreakdownItem) => React.ReactNode;
  /** What the period before is called, to say the picked row's change in full. */
  comparedTo?: string;
  splitError?: string;
  onRetrySplit?: () => void;
}) {
  const { accent } = useAccent();
  const stacked = useStacked();
  const { hideAmounts } = usePrivacy();
  const shown = expanded ? breakdown : breakdown.slice(0, COLLAPSED_COUNT);
  const rounded = allocateRoundedMinor(
    breakdown.map((row) => row.totalMinor),
    spentMinor
  );
  const selected = breakdown.find((row) => row.categoryId === selectedId);
  const fallbackIcon = splitCaption ? 'wallet-outline' : 'tag';
  const groupLabel = splitCaption ? 'accounts' : 'categories';
  // Refunds can leave the parent below its own rows: shares are then of the rows, so none passes 100%.
  const splitTotal = Math.max(
    selected?.totalMinor ?? 0,
    split?.reduce((sum, row) => sum + row.totalMinor, 0) ?? 0
  );
  const close = () => {
    if (selected) onSelect(selected);
  };
  const selectedChange = selected && changes.get(selected.categoryId);
  const selectedMasked = hideAmounts && !!selected?.isSensitive;
  return (
    <>
      <View>
        {heading}
        <CategoryBar breakdown={breakdown} selectedId={selectedId} />
        <View style={styles.tile}>
          {shown.map((row, i) => {
            const change = changes.get(row.categoryId);
            const masked = hideAmounts && row.isSensitive;
            const diff = change && !change.isNew ? change.diffMinor : 0;
            const changeText = !change
              ? null
              : change.isNew
                ? 'new'
                : diff === 0
                  ? null
                  : `${diff > 0 ? '↑' : '↓'} ${formatMaskableMoney(Math.abs(diff), { masked })}`;
            const changeSpoken = !change
              ? null
              : change.isNew
                ? 'new'
                : diff !== 0 &&
                  `${formatMaskableMoney(Math.abs(diff), { masked })} ${diff > 0 ? 'more' : 'less'}`;
            const share =
              spentMinor > 0 ? Math.max(0, Math.min(100, (row.totalMinor / spentMinor) * 100)) : 0;

            return (
              <Pressable
                key={row.categoryId}
                onPress={() => onSelect(row)}
                style={withPressedTint(accent, [
                  styles.catRow,
                  selectedId === row.categoryId && { backgroundColor: softTint(accent, 0.16) },
                ])}
                accessibilityRole="button"
                accessibilityLabel={`${row.name}. Open breakdown`}
                // The label stands in for the row's text, so the figures are read out here.
                accessibilityValue={{
                  text: [formatMaskableMoney(rounded[i], { masked }), sharePct(share / 100), changeSpoken]
                    .filter(Boolean)
                    .join(', '),
                }}
                accessibilityState={{ selected: selectedId === row.categoryId }}
              >
                {i > 0 && <View style={styles.rowRule} />}
                <CategoryIcon name={iconOf?.(row.categoryId) ?? fallbackIcon} color={row.color} />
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
                    <Text style={styles.stripSub}>{sharePct(share / 100)}</Text>
                    {changeText != null && (
                      <Text
                        style={[
                          styles.catDelta,
                          {
                            color:
                              (change!.isNew || diff > 0) === (kind === 'expense')
                                ? theme.colors.expenseText
                                : theme.colors.incomeText,
                          },
                        ]}
                      >
                        {changeText}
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
              onPress={() => {
                haptics.tap();
                onToggleExpanded();
              }}
              accessibilityState={{ expanded }}
              style={withPressedTint(accent, styles.catMore)}
              accessibilityRole="button"
              accessibilityLabel={
                expanded ? `Show less, ${groupLabel}` : `See all ${breakdown.length} ${groupLabel}`
              }
            >
              <Text style={styles.catMoreText}>{expanded ? 'Show less' : `See all ${breakdown.length}`}</Text>
              <FoldChevron open={expanded} size={14} color={theme.colors.textMuted} />
            </Pressable>
          )}
        </View>
      </View>
      <ModalSheet
        visible={!!selected}
        onClose={close}
        title={selected?.name}
        subtitle={kind === 'income' ? 'Income breakdown' : 'Spending breakdown'}
      >
        {selected && (
          <>
            <View style={styles.breakdownSummary}>
              <View>
                <Text style={styles.sumKicker}>{kind === 'income' ? 'Total income' : 'Total spending'}</Text>
                <Amount
                  minor={rounded[breakdown.indexOf(selected)]}
                  sensitive={selected.isSensitive}
                  style={styles.breakdownAmount}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                />
                {comparedTo && selectedChange && !selectedChange.isNew && selectedChange.diffMinor !== 0 && (
                  <Text style={styles.trendRead}>
                    {`${formatMaskableMoney(Math.abs(selectedChange.diffMinor), { masked: selectedMasked })} ${selectedChange.diffMinor > 0 ? 'more' : 'less'} than ${comparedTo}`}
                  </Text>
                )}
              </View>
            </View>
            {splitError ? (
              <ErrorBanner
                placement="flush"
                title="Couldn’t load this breakdown"
                detail={splitError}
                onRetry={onRetrySplit}
              />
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
                  <Text style={styles.breakdownHeading} accessibilityRole="header">
                    {splitCaption ?? 'By subcategory'}
                  </Text>
                  {split.map((row) => (
                    <View key={row.categoryId} style={styles.catSplitRow}>
                      <View style={[styles.catDot, { backgroundColor: chartColor(row.color) }]} />
                      <Text style={styles.catSplitName}>{row.name}</Text>
                      <Text style={styles.catPct}>
                        {sharePct(splitTotal > 0 ? row.totalMinor / splitTotal : 0)}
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
            {renderDetail?.(selected)}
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
          </>
        )}
      </ModalSheet>
    </>
  );
}
