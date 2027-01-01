import type { ComponentProps } from 'react';
import { Linking, View } from 'react-native';
import { FigureBlock } from '@/features/shared/FigureBlock';
import { ProgressRule } from '@/features/shared/ProgressRule';
import { screenStyles as h } from '@/components/screenStyles';
import { SettingsRow } from '@/components/SettingsRow';
import { Text } from '@/components/Text';
import { SheetLink } from '@/components/SheetActions';
import { theme } from '@/constants/theme';
import type { Wish } from '@/db/wishlist';
import { retentionCutoff } from '@/db/deletedRetention';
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
    <View>
      <FigureBlock
        inSheet
        label={item.name}
        figure={money(item.actual ?? item.price)}
        sub={
          item.purchase
            ? item.bought
              ? 'Paid from ' +
                item.paidFrom +
                ' on ' +
                dayMonthYear(item.bought) +
                ' · planned ' +
                money(item.price)
              : item.purchaseDeletedAt && item.purchaseDeletedAt >= retentionCutoff(new Date())
                ? 'Its expense was deleted. Restore it from Recently deleted, or unlink it.'
                : 'Its expense was deleted. Unlink it to open this wish again.'
            : item.archived
              ? 'Removed · no funds held'
              : item.account
                ? money(item.reserved) +
                  ' reserved in ' +
                  (sourceName ?? 'an archived account') +
                  (underfunded ? '' : ' · ' + money(item.price - item.reserved) + ' remaining')
                : 'No money set aside'
        }
      >
        {!item.purchase && !item.archived && !!item.account && !underfunded && item.price > 0 && (
          <ProgressRule
            animKey={'wish-summary:' + item.id}
            size="figure"
            pct={(100 * item.reserved) / item.price}
            color={item.reserved >= item.price ? theme.colors.incomeText : undefined}
            style={{ marginTop: 18 }}
          />
        )}
      </FigureBlock>
      {underfunded && (
        <Text style={s.problem}>
          This account is unavailable or no longer covers all reservations. Review it before buying.
        </Text>
      )}
    </View>
  );
}

type Row = Omit<ComponentProps<typeof SettingsRow>, 'divider' | 'compact'>;

/** The first page of a saved wish: its dates, its link and its prices as rows on one tile, and what can be done with it. */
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
  const openLink = () => {
    const failed = () => onError('Couldn’t open this link.');
    if (validProductUrl(item.url)) void Linking.openURL(item.url).catch(failed);
    else failed();
  };
  const rows: Row[] = [];
  if (!item.archived && !item.purchase)
    rows.push(
      { icon: 'pencil-outline', label: 'Edit or set money aside', onPress: () => onPage('edit') },
      {
        icon: 'link-variant',
        label: 'Link an expense',
        sub: 'If you have already recorded it',
        onPress: () => onPage('link'),
      }
    );
  if (item.url) rows.push({ icon: 'open-in-new', label: 'Open product link', onPress: openLink });
  if (item.target)
    rows.push({ icon: 'calendar-blank-outline', label: 'Buy by', value: dayMonthYear(item.target) });
  if (item.reminder && item.reminder >= today)
    rows.push({ icon: 'bell-outline', label: 'Reminder', value: dayMonthYear(item.reminder) });
  return (
    <>
      {rows.length > 0 && (
        <View style={[h.card, h.cardInSheet]}>
          {rows.map((row, i) => (
            <SettingsRow key={row.label} compact divider={i > 0} {...row} />
          ))}
        </View>
      )}
      <Prices item={item} />
      {!!item.note && (
        <View style={[h.card, h.cardInSheet, s.note]}>
          <Text style={s.meta}>Note</Text>
          <Text style={s.noteText}>{item.note}</Text>
        </View>
      )}
      {item.archived ? (
        <SheetLink label="Delete for good" onPress={() => onPage('delete')} />
      ) : (
        <SheetLink label="Remove wish" onPress={() => onPage('remove')} />
      )}
    </>
  );
}

const CONFIRM_NOTES: Partial<Record<WishPage, string>> = {
  delete: 'Deletes the wish and its price history for good. Expenses stay in Activity.',
  remove: 'Releases what’s set aside and moves the wish to Removed. Expenses stay in Activity.',
  restore: 'Brings the wish back with nothing set aside.',
  unlink: 'Moves the wish back to Active. The expense stays in Activity.',
};

/** What a removal, restore, unlink or delete does, said before its button. */
export function WishConfirmNote({ page }: { page: WishPage }) {
  const note = CONFIRM_NOTES[page];
  return note ? <Text style={s.hint}>{note}</Text> : null;
}
