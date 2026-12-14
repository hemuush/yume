import { Text } from '@/components/Text';
import { formatMoneyExact as money } from '@/lib/money';
import { wishStyles as s } from './wish.styles';
import { useState, useEffect } from 'react';
import { dayMonthYear } from '@/lib/dateLabels';
import { ScaleButton } from '@/components/ScaleButton';
import Animated from 'react-native-reanimated';
import { CONTENT_ENTER } from '@/lib/animation';
import { View } from 'react-native';
import { wishPrices, type Wish } from '@/db/wishlist';

export function Prices({ item }: { item: Wish }) {
  const [prices, setPrices] = useState<Awaited<ReturnType<typeof wishPrices>>>();
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    let live = true;
    wishPrices(item.id)
      .then((rows) => {
        if (live) setPrices(rows);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [item.id]);
  if (failed) return <Text style={s.meta}>Could not load price history. Reopen this wish to retry.</Text>;
  if (!prices?.length) return null;
  const change = item.price - prices[prices.length - 1].price;
  return (
    <View style={s.panel}>
      <ScaleButton
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={[s.line, { minHeight: 44 }]}
      >
        <Text style={s.title}>Price history ({prices.length})</Text>
        <Text style={s.meta}>
          {expanded
            ? 'Hide'
            : change === 0
              ? 'Show'
              : money(Math.abs(change)) + (change < 0 ? ' lower' : ' higher')}
        </Text>
      </ScaleButton>
      {expanded && (
        <Animated.View entering={CONTENT_ENTER}>
          {prices.map((p, i) => (
            <View key={prices.length - i} style={s.line}>
              <Text style={s.meta}>{dayMonthYear(p.date)}</Text>
              <Text style={s.title}>{money(p.price)}</Text>
            </View>
          ))}
        </Animated.View>
      )}
    </View>
  );
}
