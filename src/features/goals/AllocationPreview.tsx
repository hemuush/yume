import { Text } from '@/components/Text';
import { formatMaskableMoney } from '@/lib/money';
import { wishStyles as s } from './wish.styles';
import { View, Keyboard } from 'react-native';
import { PrimaryButton } from '@/components/PrimaryButton';
import { allocationImpact, type Allocation } from './allocationImpact';
import type { Wish } from '@/db/wishlist';

const money = (minor: number) => formatMaskableMoney(minor, { exact: true });

export function AllocationPreview({
  id,
  allocations,
  price,
  item,
  proposed,
  releasing,
  purchase,
  onLimit,
}: {
  id: string;
  allocations: Map<string, Allocation>;
  price?: number;
  item?: Wish;
  proposed: number;
  releasing?: string;
  purchase?: { name: string; outflow: number };
  onLimit?: (amount: number) => void;
}) {
  const summary = allocations.get(id);
  if (!summary) return <Text style={s.problem}>Account unavailable. Choose another account.</Text>;
  const own = item?.account === id ? item.reserved : 0;
  const { follower } = summary;
  const delta = proposed - own + (purchase?.outflow ?? 0);
  const {
    before: availableMinor,
    remaining,
    after,
    maximum,
    protectedLimit: limit,
    dropsBelow,
  } = allocationImpact(summary, delta, own, price && price > 0 ? price : undefined);
  const needsPrice = !!onLimit && (!price || price <= 0 || !Number.isSafeInteger(price));
  const invalid = !Number.isSafeInteger(proposed) || proposed < 0;
  const exceeds = !purchase && proposed > maximum;
  if (purchase && !follower && (!summary.reservedMinor || remaining >= 0)) return null;
  return (
    <View style={s.panel}>
      {purchase ? (
        <Text style={s.title}>{purchase.name} after purchase</Text>
      ) : releasing ? (
        <Text style={s.title}>
          Release {money(own)} from {releasing}
        </Text>
      ) : (
        <>
          <Text style={s.title}>
            {own > 0 && summary.balanceMinor < summary.reservedMinor
              ? money(own) + ' reserved · no extra funds available'
              : needsPrice
                ? 'Enter a price to check how much you can set aside'
                : follower
                  ? availableMinor >= follower.targetMinor
                    ? money(limit) + ' for this wish keeps ' + follower.name + ' funded'
                    : follower.name + ' is below target'
                  : money(maximum) + ' available for this wish'}
          </Text>
          <Text style={s.meta}>
            {money(summary.balanceMinor)} balance · {money(summary.reservedMinor)} reserved
            {own ? ' including ' + money(own) + ' for this wish' : ''}
          </Text>
        </>
      )}
      {(invalid || exceeds) && summary.reservedMinor > summary.balanceMinor && (
        <Text style={s.error}>
          Account currently short by {money(summary.reservedMinor - summary.balanceMinor)}.
        </Text>
      )}
      {invalid ? (
        <Text style={s.error}>Enter a valid amount.</Text>
      ) : exceeds ? (
        <Text style={s.error}>You can keep up to {money(maximum)} for this wish.</Text>
      ) : (
        <>
          {follower || delta !== 0 ? (
            <Text style={s.title}>
              {follower?.name ?? 'Available'} · {money(availableMinor)} → {money(after)}
            </Text>
          ) : null}
          {remaining < 0 ? (
            <Text style={s.error}>
              Short by {money(-remaining)} after {purchase ? 'purchase' : 'saving'}.
            </Text>
          ) : dropsBelow && follower ? (
            <>
              <Text style={s.error}>
                {follower.name} will fall {money(follower.targetMinor - after)} below its{' '}
                {money(follower.targetMinor)} target.
              </Text>
              {onLimit && !needsPrice && (
                <PrimaryButton
                  compact
                  variant="secondary"
                  title={
                    limit
                      ? 'Set aside ' + money(limit) + ' and keep goal funded'
                      : 'Keep goal funded · set aside nothing'
                  }
                  onPress={() => {
                    Keyboard.dismiss();
                    onLimit(limit);
                  }}
                />
              )}
            </>
          ) : follower && !purchase && !releasing ? (
            <Text style={s.meta}>
              {after > availableMinor
                ? 'Releasing money increases goal progress. '
                : after < availableMinor
                  ? 'Setting money aside reduces goal progress. '
                  : ''}
              No money moves.
            </Text>
          ) : null}
        </>
      )}
    </View>
  );
}
