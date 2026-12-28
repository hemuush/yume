import { chartColor } from '@/lib/categoryTone';
import { View, Pressable, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { CategoryIcon } from '@/components/CategoryIcon';
import { ErrorBanner } from '@/components/ErrorBanner';
import { ShareRing } from './ShareRing';
import { useStacked } from '@/hooks/useStacked';
import { CategoryBar } from './CategoryBar';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { ModalSheet } from '@/components/ModalSheet';
import type { CategoryBreakdownItem } from '@/db/reports';
import { formatPctChange, sharePct } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { allocateRoundedMinor, roundedMinor } from '@/lib/round';
import { theme } from '@/constants/theme';
import { GrowFill } from '@/components/GrowFill';
import { styles } from './reports.styles';
import { softTint } from '@/components/softTint';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';

/** Rows shown before "See all". */
export const COLLAPSED_COUNT = 5;
const DELTA_MIN_PCT = 10;

/** Aligned category/account rows; details open in one sheet without dimming the report. */
export function CategoryList({
  heading,
  breakdown,
  spentMinor,
  deltas,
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
}: {
  heading?: React.ReactNode;
  breakdown: CategoryBreakdownItem[];
  spentMinor: number;
  deltas: Map<string, number | null>;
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
  return (
    <>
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
          const color = chartColor(row.color);
          const delta = deltas.get(row.categoryId);
          const shownDelta = delta != null && Math.abs(delta) >= DELTA_MIN_PCT ? delta : null;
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
              // The label stands in for the row's text, so the figures are read out here.
              accessibilityValue={{
                text: [
                  formatMaskableMoney(rounded[i], { masked: hideAmounts && row.isSensitive }),
                  sharePct(share / 100),
                  shownDelta != null && `${shownDelta > 0 ? 'up' : 'down'} ${formatPctChange(shownDelta)}`,
                ]
                  .filter(Boolean)
                  .join(', '),
              }}
              accessibilityState={{ selected: selectedId === row.categoryId }}
            >
              <CategoryIcon
                name={iconOf?.(row.categoryId) ?? fallbackIcon}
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
                  <Text style={styles.stripSub}>{sharePct(share / 100)}</Text>
                  {shownDelta != null && (
                    <Text
                      style={[
                        styles.catDelta,
                        {
                          color:
                            shownDelta > 0 === (kind === 'expense')
                              ? theme.colors.expenseText
                              : theme.colors.incomeText,
                        },
                      ]}
                    >
                      {shownDelta > 0 ? '↑' : '↓'}
                      {formatPctChange(shownDelta)}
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
            <Feather
              name={expanded ? 'chevron-up' : 'chevron-down'}
              size={14}
              color={theme.colors.textMuted}
            />
          </Pressable>
        )}
      </View>
      <ModalSheet
        visible={!!selected}
        onClose={close}
        title={selected?.name}
        subtitle={kind === 'income' ? 'Income breakdown' : 'Spending breakdown'}
      >
        {selected && (
          <>
            <View style={[styles.breakdownSummary, { backgroundColor: softTint(selected.color, 0.14) }]}>
              <CategoryIcon name={iconOf?.(selected.categoryId) ?? fallbackIcon} color={selected.color} />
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
