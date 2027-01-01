import { screenStyles as h } from '@/components/screenStyles';
import { SettingsRow } from '@/components/SettingsRow';
import { Text } from '@/components/Text';
import { haptics } from '@/lib/haptics';
import { formatMoneyExact as money } from '@/lib/money';
import { plural } from '@/lib/plural';
import { wishStyles as s } from './wish.styles';
import { useState, useEffect } from 'react';
import { dayMonthYear } from '@/lib/dateLabels';
import { Collapsible } from '@/components/Collapsible';
import { View } from 'react-native';
import { wishPrices, type Wish } from '@/db/wishlist';

/** What a wish has cost since it was added: a row on a tile of its own that opens into the earlier prices. */
export function Prices({ item }: { item: Wish }) {
  const [prices, setPrices] = useState<Awaited<ReturnType<typeof wishPrices>>>();
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [warm, setWarm] = useState(false);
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
  if (failed) return <Text style={s.hint}>Couldn’t load price history. Reopen this wish to retry.</Text>;
  if (!prices?.length) return null;
  const change = item.price - prices[prices.length - 1].price;
  return (
    <View style={[h.card, h.cardInSheet]}>
      <SettingsRow
        compact
        icon="chart-line"
        label="Price history"
        value={
          change === 0
            ? plural(prices.length, 'price')
            : money(Math.abs(change)) + (change < 0 ? ' lower' : ' higher')
        }
        expanded={expanded}
        onPressIn={() => setWarm(true)}
        onPress={() => {
          haptics.tap();
          setExpanded(!expanded);
        }}
      />
      <Collapsible open={expanded} warm={warm} estimate={prices.length * 22}>
        <View style={s.prices}>
          {prices.map((p, i) => (
            <View key={prices.length - i} style={s.line}>
              <Text style={s.meta}>{dayMonthYear(p.date)}</Text>
              <Text style={s.price}>{money(p.price)}</Text>
            </View>
          ))}
        </View>
      </Collapsible>
    </View>
  );
}
