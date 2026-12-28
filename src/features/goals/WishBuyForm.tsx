import { Keyboard, View } from 'react-native';
import { AmountField } from '@/components/AmountField';
import { Chip } from '@/components/Chip';
import { DateField } from '@/components/DateField';
import { Text } from '@/components/Text';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import type { Wish } from '@/db/wishlist';
import { formatMoneyExact as money } from '@/lib/money';
import { AllocationPreview } from './AllocationPreview';
import { WishCategoryField } from './WishCategoryField';
import { parsePrice, payersOf, type PurchaseFields, type purchasePlan } from './wishForms';
import type { WishData } from './wishlistData';
import { wishStyles as s } from './wish.styles';

/** Recording a wish as bought: the price paid, the account, category and date, and what it does to the reservations. */
export function WishBuyForm({
  item,
  data,
  today,
  purchase,
  plan,
  onChange,
}: {
  item: Wish;
  data: WishData;
  today: string;
  purchase: PurchaseFields;
  plan: ReturnType<typeof purchasePlan>;
  onChange: (patch: Partial<PurchaseFields>) => void;
}) {
  const { actual, payer: payerId, category, date, transfer } = purchase;
  const { paid, source, payer, eligible, transferable, canMove, transferred } = plan;
  const payers = payersOf(data);
  return (
    <>
      <AmountField
        label="Actual price"
        value={actual}
        onChangeText={(value) => {
          const tooMuch = Math.min(item.reserved, parsePrice(value)) > transferable;
          onChange({ actual: value, ...(tooMuch ? { transfer: false } : {}) });
        }}
      />
      {paid > 0 && paid !== item.price && (
        <Text style={s.meta}>
          {money(Math.abs(item.price - paid))} {paid < item.price ? 'below' : 'above'} your planned price
        </Text>
      )}
      <Text style={s.fieldLabel}>Paid from</Text>
      <View style={s.chips}>
        {payers.map((a) => (
          <Chip
            key={a.id}
            label={a.name}
            active={a.id === payerId}
            onPress={() => {
              Keyboard.dismiss();
              onChange({ payer: a.id, transfer: false });
            }}
          />
        ))}
      </View>
      {!payers.length && (
        <Text style={s.error}>Add a bank, wallet, cash or card account before recording a purchase.</Text>
      )}
      <WishCategoryField
        categories={data.categories}
        value={category}
        placeholder="Choose expense category"
        onChange={(category) => onChange({ category })}
      />
      <DateField label="Purchase date" value={date} onChange={(date) => onChange({ date })} maxDate={today} />
      {eligible && paid > 0 && !canMove && (
        <Text style={s.error}>
          Only {money(transferable)} isn’t reserved elsewhere, so no transfer will be recorded.
        </Text>
      )}
      {canMove && (
        <View style={s.line}>
          <Text style={s.title}>
            Also record {money(Math.min(item.reserved, paid))} transferred from {source?.name}
          </Text>
          <ToggleSwitch
            accessibilityLabel="Record savings transfer"
            value={transfer}
            onChange={(transfer) => onChange({ transfer })}
          />
        </View>
      )}
      {paid > 0 && payer && (
        <>
          {source && source.id !== payerId && item.reserved > 0 && (
            <AllocationPreview
              allocations={data.allocations}
              key={'source' + source.id}
              id={source.id}
              item={item}
              proposed={0}
              purchase={{ name: source.name, outflow: transferred }}
            />
          )}
          {payer.type !== 'credit_card' && (
            <AllocationPreview
              allocations={data.allocations}
              key={'payer' + payer.id}
              id={payer.id}
              item={item}
              proposed={0}
              purchase={{ name: payer.name, outflow: paid - transferred }}
            />
          )}
        </>
      )}
      <Text style={s.meta}>
        Records one expense{item.reserved ? ` and releases ${money(item.reserved)}` : ''}.
        {canMove ? ' Add the transfer only if it isn’t recorded yet.' : ''}
      </Text>
    </>
  );
}
