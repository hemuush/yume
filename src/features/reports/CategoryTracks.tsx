import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { Text } from '@/components/Text';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Collapsible } from '@/components/Collapsible';
import { formatMoney } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import type { Category } from '@/types';
import type { CategoryAgainstUsual } from './reportsInsights';
import { styles } from './reports.styles';

/** Like every long list in Reports, this shows the first few and offers the rest. */
const TRACKS_SHOWN = 3;

function TrackRow({
  row: r,
  cat,
  first,
  inProgress,
  onOpen,
}: {
  row: CategoryAgainstUsual;
  cat: Category | undefined;
  first: boolean;
  inProgress: boolean;
  onOpen: (categoryId: string) => void;
}) {
  const { accent } = useAccent();
  const now = formatMoney(roundedMinor(r.nowMinor));
  const usual = formatMoney(roundedMinor(r.usualMinor));
  // The difference in money, "₹1,900 more": a percentage of an average says less.
  const diff = roundedMinor(r.nowMinor) - roundedMinor(r.usualMinor);
  const near = r.pct >= 95 && r.pct <= 105;
  const gap = near ? 'As usual' : `${formatMoney(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'}`;
  return (
    <Pressable
      onPress={() => onOpen(r.categoryId)}
      style={withPressedTint(accent, [styles.trackRow, first && { borderTopWidth: 0 }])}
      accessibilityRole="button"
      accessibilityLabel={`${r.name}, ${now}${inProgress ? ' so far' : ''}, ${gap}, usual ${usual}. Open`}
    >
      <CategoryIcon
        size={14}
        square={28}
        round
        name={cat?.icon ?? 'shape-outline'}
        color={cat?.color ?? r.color}
      />
      <View style={styles.trackMid}>
        <Text style={styles.trackName} numberOfLines={2}>
          {r.name}
        </Text>
        <Text style={styles.trackSub}>{`${now}${inProgress ? ' so far' : ''} · usual\u00A0${usual}`}</Text>
      </View>
      <Text style={[styles.trackGap, !near && (diff > 0 ? styles.trackGapOver : styles.trackGapUnder)]}>
        {gap}
      </Text>
    </Pressable>
  );
}

/**
 * Trends: each category's latest month beside its own earlier months, furthest over its usual first.
 * A row opens that category's page.
 */
export function CategoryTracks({
  rows,
  catById,
  inProgress,
  onOpen,
}: {
  rows: CategoryAgainstUsual[];
  catById: Map<string, Category>;
  /** The latest month is still going: amounts read "so far". */
  inProgress: boolean;
  onOpen: (categoryId: string) => void;
}) {
  const { accent } = useAccent();
  const [expanded, setExpanded] = useState(false);
  if (rows.length === 0) return null;
  const hidden = rows.length - TRACKS_SHOWN;
  const months = rows[0].totalsMinor.length;
  const track = (r: CategoryAgainstUsual, i: number) => (
    <TrackRow
      key={r.categoryId}
      row={r}
      cat={catById.get(r.categoryId)}
      first={i === 0}
      inProgress={inProgress}
      onOpen={onOpen}
    />
  );

  return (
    <View style={styles.tracksBlock}>
      <View style={styles.storyHead}>
        <Text style={styles.blockTitle}>Against your usual</Text>
        <Text style={styles.storyPos}>Last {months} months</Text>
      </View>
      <View style={styles.tracksCard}>
        {rows.slice(0, TRACKS_SHOWN).map(track)}
        <Collapsible open={expanded}>
          {() => <View>{rows.slice(TRACKS_SHOWN).map((r, i) => track(r, i + TRACKS_SHOWN))}</View>}
        </Collapsible>
        {hidden > 0 && (
          <Pressable
            onPress={() => setExpanded((v) => !v)}
            style={withPressedTint(accent, styles.trackFoot)}
            accessibilityRole="button"
          >
            <Text style={styles.trackFootText}>
              {expanded
                ? `All ${rows.length} categories`
                : `${hidden} more ${hidden === 1 ? 'category' : 'categories'}`}
            </Text>
            <Text style={styles.trackFootLink}>{expanded ? 'Show less' : 'See all →'}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
