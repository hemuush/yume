import { Text } from '@/components/Text';
import type { TransactionLink } from '@/db/ledger';
import { styles } from './transactions.styles';

const LINKED: Record<NonNullable<TransactionLink>['kind'], string> = {
  loan: 'A loan EMI payment can’t be edited directly. Undo it to put the EMI back to pending.',
  person:
    'To change its amount, date or note, open it in their history in Friends & family. Undo removes it from their balance too.',
  'loan-unlinked':
    'A loan recorded this: money lent or borrowed, a fee or a prepayment. The latest prepayment can be undone from the loan’s ⋯ menu, and a late fee goes with its EMI.',
  'refund-expected':
    'Its refund follows an edit. To delete it, undo any refund received, then stop tracking.',
  'refund-received': 'To edit this refund, undo its receipt first.',
};

/** Why an entry cannot be edited here, and what to do instead. Nothing for an ordinary one. */
export function EntryLinkNote({
  link,
  failed,
}: {
  /** undefined while it is being looked up. */
  link: TransactionLink | undefined;
  /** The lookup failed, so the entry is treated as an ordinary one. */
  failed: boolean;
}) {
  const text =
    link === undefined
      ? 'Checking…'
      : link
        ? LINKED[link.kind]
        : failed
          ? 'Couldn’t check whether this entry is tied to a loan or a person. You can still edit it.'
          : null;
  return text ? <Text style={styles.hintText}>{text}</Text> : null;
}
