import { memo, useMemo, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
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
  const biggest = Math.max(1, ...holdings.map((h) => h.valueMinor)) / Math.max(1, total);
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
      <ListCard style={styles.card}>
        {ordered.map((holding, i) => (
          <HoldingRow
            key={holding.id}
            holding={holding}
            tone={tones.get(holding.id)}
            share={total > 0 ? Math.max(0, holding.valueMinor) / total : 0}
            biggest={biggest}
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
    card: { borderRadius: 14 },
    sort: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 22 },
    sortText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
  })
);
