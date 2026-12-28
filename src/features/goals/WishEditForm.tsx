import { useRef, useState } from 'react';
import { Keyboard, View, type TextInputInstance } from 'react-native';
import { AmountField } from '@/components/AmountField';
import { Chip } from '@/components/Chip';
import { ChoiceRow } from '@/components/ChoiceRow';
import { Collapsible } from '@/components/Collapsible';
import { DateField } from '@/components/DateField';
import { FormInput } from '@/components/FormInput';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import type { Wish, WishDraft } from '@/db/wishlist';
import { addDaysToIsoDate, addMonthsToIsoDate } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import { formatMoneyExact as money } from '@/lib/money';
import { AllocationPreview } from './AllocationPreview';
import { goalPlan } from './goalPlan';
import { WishCategoryField } from './WishCategoryField';
import { heldOf, parsePrice, priceText, type WishFields } from './wishForms';
import type { WishData } from './wishlistData';
import { wishStyles as s } from './wish.styles';

/** The form for a new wish or a saved one: what it is, its price, what is set aside for it, and the optional details. */
export function WishEditForm({
  item,
  data,
  today,
  draft,
  onChange,
}: {
  item?: Wish;
  data: WishData;
  today: string;
  draft: WishFields;
  onChange: (patch: Partial<WishFields>) => void;
}) {
  const { name, price, priority, reminder, target, note, url, account, reserved, category } = draft;
  const priceInput = useRef<TextInputInstance>(null);
  const noteInput = useRef<TextInputInstance>(null);
  const [options, setOptions] = useState(
    !!(note || url || reminder || target || category || priority !== 'normal')
  );
  const [warm, setWarm] = useState(false);
  const tomorrow = addDaysToIsoDate(today, 1);
  const source = data.accounts.find((a) => a.id === item?.account);
  const priceMinor = parsePrice(price);
  const held = heldOf(draft);
  const planned = goalPlan(
    {
      currentAmountMinor: held || 0,
      targetAmountMinor: priceMinor || 0,
      targetDate: target,
      createdAt: today,
    },
    today
  );
  return (
    <>
      <FormInput
        label="Item name"
        returnKeyType="next"
        onSubmitEditing={() => priceInput.current?.focus()}
        value={name}
        onChangeText={(name) => onChange({ name })}
        placeholder="e.g. Noise-cancelling headphones"
        maxLength={80}
      />
      <AmountField
        ref={priceInput}
        label="Expected price"
        value={price}
        onChangeText={(price) => onChange({ price })}
        placeholder="0"
      />
      <Text style={s.fieldLabel}>Set aside from</Text>
      <View style={s.chips}>
        <Chip
          label="No account"
          active={!account}
          onPress={() => {
            Keyboard.dismiss();
            onChange({ account: null, reserved: '' });
          }}
        />
        {data.accounts
          .filter((a) => a.type !== 'credit_card' && !a.investment)
          .map((a) => (
            <Chip
              key={a.id}
              active={account === a.id}
              label={a.name}
              onPress={() => {
                Keyboard.dismiss();
                onChange({ account: a.id });
              }}
            />
          ))}
      </View>
      {account ? (
        <>
          <AmountField
            label="Total to set aside for this wish"
            value={reserved}
            onChangeText={(reserved) => onChange({ reserved })}
            placeholder="0"
          />
          <AllocationPreview
            allocations={data.allocations}
            key={account}
            id={account}
            item={item}
            price={priceMinor}
            proposed={held}
            onLimit={(n) => onChange({ reserved: priceText(n) })}
          />
        </>
      ) : (
        <Text style={s.meta}>
          {item?.reserved
            ? 'Saving releases what’s set aside. No money moves.'
            : 'You can set money aside later.'}
        </Text>
      )}
      {!!item?.reserved && !!item.account && item.account !== account && (
        <AllocationPreview
          allocations={data.allocations}
          key={'release' + item.account}
          id={item.account}
          item={item}
          proposed={0}
          releasing={source?.name ?? 'previous account'}
        />
      )}
      {held > 0 && priceMinor > 0 && (
        <Text style={s.title}>
          {held > priceMinor
            ? 'Reduce the reservation to the new price.'
            : money(priceMinor - held) + ' left to reserve'}
        </Text>
      )}
      <View>
        <PrimaryButton
          compact
          variant="secondary"
          title={options ? 'Hide details' : 'More details'}
          accessibilityState={{ expanded: options }}
          onPressIn={() => setWarm(true)}
          onPress={() => {
            haptics.tap();
            Keyboard.dismiss();
            setOptions(!options);
          }}
        />
        <Collapsible open={options} warm={warm} estimate={360}>
          <View style={s.optional}>
            <ChoiceRow<WishDraft['priority']>
              label="Priority"
              options={[
                { value: 'high', label: 'High' },
                { value: 'normal', label: 'Normal' },
                { value: 'later', label: 'Later' },
              ]}
              value={priority}
              onChange={(priority) => onChange({ priority })}
            />
            <View style={s.line}>
              <Text style={s.title}>Buy by a date</Text>
              <ToggleSwitch
                accessibilityLabel="Buy by a date"
                value={!!target}
                onChange={(on) => onChange({ target: on ? addMonthsToIsoDate(today, 1) : null })}
              />
            </View>
            {target && (
              <DateField
                label="Buy by"
                value={target}
                minDate={today}
                onChange={(target) => onChange({ target })}
              />
            )}
            {!!planned.perMonthMinor && (
              <Text style={s.meta}>{money(planned.perMonthMinor)} a month to reach this price</Text>
            )}
            <View style={s.line}>
              <Text style={s.title}>Remind me to review</Text>
              <ToggleSwitch
                accessibilityLabel="Remind me to review"
                value={!!reminder}
                onChange={(on) =>
                  onChange({
                    reminder: on
                      ? target && target >= tomorrow
                        ? target
                        : addDaysToIsoDate(today, 7)
                      : null,
                  })
                }
              />
            </View>
            {reminder && (
              <>
                <DateField
                  label="Reminder date"
                  value={reminder}
                  minDate={tomorrow}
                  onChange={(reminder) => onChange({ reminder })}
                />
                <Text style={s.meta}>
                  {reminder < today
                    ? 'This reminder has passed. Choose a new date.'
                    : 'The reminder doesn’t name the item or its price.'}
                </Text>
              </>
            )}
            <WishCategoryField
              categories={data.categories}
              value={category}
              placeholder="Pick a category (optional)"
              optional
              onChange={(category) => onChange({ category })}
            />
            <FormInput
              label="Product link"
              keyboardType="url"
              returnKeyType="next"
              onSubmitEditing={() => noteInput.current?.focus()}
              placeholder="https://"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={2048}
              value={url}
              onChangeText={(url) => onChange({ url })}
            />
            <FormInput
              ref={noteInput}
              label="Note"
              returnKeyType="done"
              placeholder="Size, colour or model"
              value={note}
              onChangeText={(note) => onChange({ note })}
              maxLength={240}
            />
          </View>
        </Collapsible>
      </View>
    </>
  );
}
