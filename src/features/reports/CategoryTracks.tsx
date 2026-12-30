import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { chartColor } from '@/lib/categoryTone';
import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { Text } from '@/components/Text';
import { CategoryIcon } from '@/components/CategoryIcon';
import { haptics } from '@/lib/haptics';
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
  const gap = roundedMinor(r.nowMinor) - roundedMinor(r.usualMinor);
  const scale = Math.max(r.nowMinor, r.usualMinor, 1);
  return (
    <Pressable
      onPress={() => onOpen(r.categoryId)}
      style={withPressedTint(accent, [styles.trackRow, first && { borderTopWidth: 0 }])}
      accessibilityRole="button"
      accessibilityLabel={`${r.name}, ${now}${inProgress ? ' so far' : ''}, ${r.pct}% of your usual ${usual}. Open`}
    >
      <CategoryIcon
        size={15}
        square={32}
        round
        name={cat?.icon ?? 'shape-outline'}
        color={cat?.color ?? r.color}
      />
      <View style={styles.trackMid}>
        <View style={styles.trackTop}>
          <Text style={styles.trackName} numberOfLines={2}>
            {r.name}
          </Text>
          <Text
            style={[styles.trackPct, r.pct > 105 && styles.trackPctOver, r.pct < 95 && styles.trackPctUnder]}
          >
            {gap === 0 ? 'As usual' : `${formatMoney(Math.abs(gap))} ${gap > 0 ? 'over' : 'under'}`}
          </Text>
        </View>
        {/* The bar is this month; the mark on it is the usual one. */}
        <View style={styles.trackBar}>
          <View style={styles.trackRail}>
            <View
              style={[
                styles.trackFill,
                {
                  width: `${(r.nowMinor / scale) * 100}%`,
                  backgroundColor: chartColor(cat?.color ?? r.color),
                },
              ]}
            />
          </View>
          <View style={[styles.trackMark, { left: `${(r.usualMinor / scale) * 100}%` }]} />
        </View>
        <Text style={styles.trackSub}>{`${now}${inProgress ? ' so far' : ''} · usual\u00A0${usual}`}</Text>
      </View>
    </Pressable>
  );
}

/**
 * Trends: each category's latest month against its own usual, furthest over its usual first.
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
  const shown = expanded ? rows : rows.slice(0, TRACKS_SHOWN);
  const hidden = rows.length - TRACKS_SHOWN;
  const months = rows[0].totalsMinor.length;

  return (
    <View style={styles.tracksBlock}>
      <View style={styles.storyHead}>
        <Text style={styles.blockTitle} accessibilityRole="header">
          Against your usual
        </Text>
        <Text style={styles.storyPos}>Last {months} months</Text>
      </View>
      <View style={styles.tracksCard}>
        {shown.map((r, i) => (
          <TrackRow
            key={r.categoryId}
            row={r}
            cat={catById.get(r.categoryId)}
            first={i === 0}
            inProgress={inProgress}
            onOpen={onOpen}
          />
        ))}
        {hidden > 0 && (
          <Pressable
            onPress={() => {
              haptics.tap();
              setExpanded((v) => !v);
            }}
            style={withPressedTint(accent, styles.trackFoot)}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
          >
            <Text style={styles.trackFootText}>
              {expanded
                ? `All ${rows.length} categories`
                : `${hidden} more ${hidden === 1 ? 'category' : 'categories'}`}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={styles.trackFootLink}>{expanded ? 'Show less' : 'See all'}</Text>
              <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={theme.colors.link} />
            </View>
          </Pressable>
        )}
      </View>
    </View>
  );
}
