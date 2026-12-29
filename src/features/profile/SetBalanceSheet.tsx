import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AmountField } from '@/components/AmountField';
import { FormError } from '@/components/FormError';
import { ModalSheet, SheetLink } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { modalFooterStyles as f } from '@/constants/theme';
import {
  getLaterEntriesMinor,
  listBalanceCorrections,
  removeBalanceCorrection,
  setActualBalance,
  type BalanceCorrection,
} from '@/db/balanceCorrections';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { isCard, openingToMinor } from '@/lib/cardOpening';
import { dayMonthYear } from '@/lib/dateLabels';
import { errorMessage } from '@/lib/errorMessage';
import { formatMoneyExact } from '@/lib/money';
import { plural } from '@/lib/plural';
import type { RowSnapshot } from '@/db/undoSnapshot';
import type { Account } from '@/types';
import { styles } from './profile.styles';

/** Corrections listed for removing; older ones stay counted. */
const LISTED = 5;

/**
 * "Set actual balance": type what the bank, wallet or cash in hand really holds, see the difference, and save it as one
 * correction dated today. It is no entry: spending, income and earlier months stay as they are.
 */
export function SetBalanceSheet({
  account,
  onClose,
  onSaved,
  onRemoved,
}: {
  account: Account;
  onClose: () => void;
  onSaved: (correction: BalanceCorrection) => void;
  /** An earlier correction was taken off; `removed` puts it back. */
  onRemoved: (removed: RowSnapshot) => void;
}) {
  const card = isCard(account.type);
  const [text, setText] = useState('');
  const [past, setPast] = useState<BalanceCorrection[]>([]);
  const [pastFailed, setPastFailed] = useState(false);
  /** What entries dated later do to the balance Yume shows; the bank doesn't have them yet. */
  const [laterMinor, setLaterMinor] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    listBalanceCorrections(account.id)
      .then((list) => alive && setPast(list))
      .catch(() => alive && setPastFailed(true));
    getLaterEntriesMinor(account.id)
      .then((later) => alive && setLaterMinor(later))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [account.id]);

  const money = (minor: number) => formatMoneyExact(Math.abs(minor), account.currency);
  /** A balance in words: a card's is what it owes. */
  const said = (minor: number) =>
    card && minor <= 0 ? `${money(minor)} owed` : `${minor < 0 ? '−' : ''}${money(minor)}`;
  // A card's field is what is owed on it, as in the account form.
  const actualMinor = text.trim() ? openingToMinor(account.type, text) : null;
  const todayMinor = account.currentBalanceMinor - laterMinor;
  const difference = actualMinor != null && Number.isFinite(actualMinor) ? actualMinor - todayMinor : null;

  const run = useSaveOnce(async (action: () => Promise<void>) => {
    setError(null);
    setSaving(true);
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  });

  return (
    <ModalSheet
      visible
      title="Set actual balance"
      onClose={onClose}
      dismissible={!saving}
      footer={
        <View style={f.footerCol}>
          <FormError message={error} />
          <PrimaryButton
            title={saving ? 'Saving…' : 'Save correction'}
            loading={saving}
            disabled={saving || !difference}
            onPress={() =>
              run(async () => {
                if (actualMinor != null) onSaved(await setActualBalance(account.id, actualMinor));
              })
            }
          />
        </View>
      }
    >
      <Text style={styles.hintText}>
        {account.name} is {said(todayMinor)} in Yume{laterMinor !== 0 ? ' today' : ''}.
        {laterMinor !== 0 &&
          ` Entries dated later (${laterMinor < 0 ? '−' : '+'}${money(laterMinor)}) come on top of what you type.`}
      </Text>
      <AmountField
        label={card ? 'Owed on it now, as per the bank' : 'What it really has now'}
        value={text}
        onChangeText={setText}
        placeholder="0"
      />
      <Text style={styles.hintText}>
        {difference
          ? `${money(difference)} ${
              card ? (difference < 0 ? 'more owed' : 'less owed') : difference < 0 ? 'less' : 'more'
            } than your entries say. `
          : difference === 0
            ? 'That matches your entries. '
            : ''}
        The difference is kept as one correction dated today. It isn’t spending or income, and earlier months
        don’t change.
      </Text>
      {past.slice(0, LISTED).map((c) => (
        <SheetLink
          key={c.id}
          disabled={saving}
          label={`Remove ${c.amountMinor < 0 ? '−' : '+'}${money(c.amountMinor)} of ${dayMonthYear(c.date)}`}
          onPress={() => run(async () => onRemoved(await removeBalanceCorrection(c.id)))}
        />
      ))}
      {past.length > LISTED && (
        <Text style={styles.hintText}>
          The {plural(past.length - LISTED, 'correction')} before{' '}
          {past.length - LISTED === 1 ? 'that' : 'those'} still{' '}
          {past.length - LISTED === 1 ? 'counts' : 'count'}.
        </Text>
      )}
      {pastFailed && (
        <Text style={styles.hintText}>Couldn’t load earlier corrections. They still count.</Text>
      )}
    </ModalSheet>
  );
}
