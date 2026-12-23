import { Linking, View } from 'react-native';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import type { Wish } from '@/db/wishlist';
import { dayMonthYear } from '@/lib/dateLabels';
import { formatMoneyExact as money } from '@/lib/money';
import { validProductUrl } from '@/lib/productLink';
import { Prices } from './Prices';
import { wishStyles as s } from './wish.styles';

/** What the wish sheet is showing: its details, a form, or the last look before a change. */
export type WishPage = 'details' | 'edit' | 'buy' | 'link' | 'remove' | 'restore' | 'unlink' | 'delete';

/** The wish at the top of every page but the form: its name, price and where the money for it stands. */
export function WishSummary({
  item,
  sourceName,
  underfunded,
}: {
  item: Wish;
  /** The account its money is set aside in; undefined once that account is archived. */
  sourceName?: string;
  underfunded: boolean;
}) {
  return (
    <View style={s.panel}>
      <Text style={s.title}>{item.name}</Text>
      <Text style={s.price}>{money(item.actual ?? item.price)}</Text>
      <Text style={s.meta}>
        {item.purchase
          ? item.bought
            ? 'Paid from ' +
              item.paidFrom +
              ' on ' +
              dayMonthYear(item.bought) +
              ' · planned ' +
              money(item.price)
            : 'Linked expense unavailable. Restore it in Activity or unlink this wish.'
          : item.archived
            ? 'Removed · no funds held'
            : item.account
              ? money(item.reserved) +
                ' reserved in ' +
                (sourceName ?? 'an archived account') +
                (underfunded ? '' : ' · ' + money(item.price - item.reserved) + ' remaining')
              : 'No money set aside'}
      </Text>
      {underfunded && (
        <Text style={s.error}>
          This account is unavailable or no longer covers all reservations. Review it before buying.
        </Text>
      )}
      {item.target && <Text style={s.meta}>Target · {dayMonthYear(item.target)}</Text>}
    </View>
  );
}

/** The first page of a saved wish: its prices, note and link, and what can be done with it. */
export function WishDetails({
  item,
  today,
  onPage,
  onError,
}: {
  item: Wish;
  today: string;
  onPage: (page: WishPage) => void;
  onError: (message: string) => void;
}) {
  return (
    <>
      {item.reminder && item.reminder >= today && (
        <Text style={s.meta}>Reminder · {dayMonthYear(item.reminder)}</Text>
      )}
      <Prices item={item} />
      {!!item.note && <Text style={s.meta}>{item.note}</Text>}
      {!!item.url && (
        <PrimaryButton
          compact
          variant="secondary"
          title="Open product link"
          onPress={() => {
            if (validProductUrl(item.url))
              void Linking.openURL(item.url).catch(() => onError('Couldn’t open this link.'));
          }}
        />
      )}
      {item.archived && (
        <PrimaryButton
          compact
          variant="secondary"
          title="Delete permanently"
          onPress={() => onPage('delete')}
        />
      )}
      {!item.archived && (
        <>
          {!item.purchase && (
            <>
              <PrimaryButton
                variant="secondary"
                title="Edit or set money aside"
                onPress={() => onPage('edit')}
              />
              <PrimaryButton
                compact
                variant="secondary"
                title="Already bought? Link an expense"
                onPress={() => onPage('link')}
              />
            </>
          )}
          <PrimaryButton compact variant="secondary" title="Remove wish" onPress={() => onPage('remove')} />
        </>
      )}
    </>
  );
}

const CONFIRM_NOTES: Partial<Record<WishPage, string>> = {
  delete:
    'Delete this wish and its price history? This can’t be undone. Expenses and transfers stay in Activity.',
  remove: 'Release reserved money and move this item to Removed. Any recorded expense stays in Activity.',
  restore: 'Restore the wish without reserving money or changing your accounts.',
  unlink:
    'Return this wish to Active. The original expense and any transfer stay in Activity. No money is reserved automatically.',
};

/** What a removal, restore, unlink or delete does, said before its button. */
export function WishConfirmNote({ page }: { page: WishPage }) {
  const note = CONFIRM_NOTES[page];
  return note ? <Text style={s.meta}>{note}</Text> : null;
}
