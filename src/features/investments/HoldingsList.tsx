import { memo, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SCREEN } from '@/components/screenStyles';
import { INVESTMENT_KIND_LABEL } from '@/lib/investment';
import Feather from '@expo/vector-icons/Feather';
import { ListCard } from '@/components/SummaryCard';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import type { Holding } from '@/lib/portfolio';
import { themedStyles } from '@/theme/themedStyles';
import { PartTitle } from './PartTitle';
import { HoldingRow } from './HoldingRow';
import type { HoldingTone } from './holdingTone';

/** Every holding on one card, the biggest first or the best return first. The order is this list's own state. */
export const HoldingsList = memo(function HoldingsList({
  holdings,
  tones,
  masked,
  onOpen,
}: {
  holdings: Holding[];
  tones: Map<string, HoldingTone>;
  masked: boolean;
  onOpen: (holding: Holding) => void;
}) {
  const [byReturn, setByReturn] = useState(false);
  const total = holdings.reduce((sum, h) => sum + Math.max(0, h.valueMinor), 0);
  // The split by kind, each in the colour of its first holding.
  const kinds = useMemo(() => {
    const byKind = new Map<string, { label: string; worth: number; color?: string }>();
    for (const h of holdings) {
      const kind = h.kind ?? 'other';
      const held = byKind.get(kind) ?? {
        label: INVESTMENT_KIND_LABEL[kind],
        worth: 0,
        color: tones.get(h.id)?.fill,
      };
      held.worth += Math.max(0, h.valueMinor);
      byKind.set(kind, held);
    }
    return [...byKind.values()].filter((k) => k.worth > 0).sort((a, b) => b.worth - a.worth);
  }, [holdings, tones]);
  const ordered = useMemo(
    () =>
      [...holdings].sort((a, b) =>
        byReturn
          ? (b.returnPct ?? -Infinity) - (a.returnPct ?? -Infinity) || b.valueMinor - a.valueMinor
          : b.valueMinor - a.valueMinor
      ),
    [holdings, byReturn]
  );
  return (
    <>
      <PartTitle title="Holdings">
        {holdings.length > 1 && !masked ? (
          <Pressable
            onPress={() => {
              haptics.tap();
              setByReturn((now) => !now);
            }}
            hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}
            style={withPressed(styles.sort)}
            accessibilityRole="button"
            accessibilityLabel={
              byReturn
                ? 'Best return first. Show the biggest first'
                : 'Biggest first. Show the best return first'
            }
          >
            <Text style={styles.sortText}>{byReturn ? 'Best return' : 'Biggest first'}</Text>
            <Feather name="chevron-down" size={14} color={theme.colors.link} />
          </Pressable>
        ) : null}
      </PartTitle>
      {kinds.length > 1 && !masked && (
        <View style={styles.mix}>
          <View style={styles.track}>
            {kinds.map((k) => (
              <View key={k.label} style={{ flex: k.worth, backgroundColor: k.color }} />
            ))}
          </View>
          <View style={styles.legend}>
            {kinds.map((k) => (
              <View key={k.label} style={styles.key}>
                <View style={[styles.dot, { backgroundColor: k.color }]} />
                <Text style={styles.keyText}>
                  {k.label} {Math.max(1, Math.round((k.worth / total) * 100))}%
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}
      <ListCard style={styles.card}>
        {ordered.map((holding, i) => (
          <HoldingRow
            key={holding.id}
            holding={holding}
            tone={tones.get(holding.id)}
            share={total > 0 ? Math.max(0, holding.valueMinor) / total : 0}
            masked={masked}
            onOpen={onOpen}
            divider={i > 0}
          />
        ))}
      </ListCard>
    </>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { borderRadius: 16 },
    mix: { marginHorizontal: SCREEN.gutter + 2, marginBottom: 8, gap: 6 },
    track: { flexDirection: 'row', gap: 1, height: 5, borderRadius: 3, overflow: 'hidden' },
    legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2 },
    key: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    dot: { width: 7, height: 7, borderRadius: 4 },
    keyText: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
    sort: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 22 },
    sortText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
  })
);
