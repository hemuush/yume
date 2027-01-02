import { Keyboard } from 'react-native';
import { AmountCard } from '@/features/add/components/AmountCard';
import type { AddEntryModel } from '@/features/add/types/addEntryModel';
import type { ReactElement } from 'react';

/** What this section of the Add page reads from the model; it is drawn again only when one of them changes. */
export const AMOUNT_KEYS = [
  'type',
  'editingId',
  'formReady',
  'refund',
  'currency',
  'expr',
  'sum',
  'shownAmount',
  'padVisible',
  'isLinked',
  'setSearchFocused',
  'setNoteEditing',
  'setPadOpen',
  'setError',
  'invalidAmount',
] as const satisfies readonly (keyof AddEntryModel)[];

type Props = { model: Pick<AddEntryModel, (typeof AMOUNT_KEYS)[number]> };
export function AddEntryAmount({ model }: Props): ReactElement {
  const {
    type,
    refund,
    currency,
    expr,
    sum,
    shownAmount,
    padVisible,
    isLinked,
    setSearchFocused,
    setNoteEditing,
    setPadOpen,
    setError,
    invalidAmount,
  } = model;

  return (
    <AmountCard
      type={model.editingId && !model.formReady ? null : type}
      refund={refund}
      amount={{
        currency,
        expr,
        isSum: sum,
        shownAmount,
        // A sum that does not come out positive is a calculation to check.
        issue: invalidAmount ? 'Enter a positive amount. Check the calculation.' : undefined,
      }}
      pad={{
        visible: padVisible,
        linked: isLinked,
        onOpen: () => {
          Keyboard.dismiss();
          setSearchFocused(false);
          setNoteEditing(false);
          setPadOpen(true);
        },
        onToggle: () => {
          Keyboard.dismiss();
          setSearchFocused(false);
          setNoteEditing(false);
          setPadOpen(!padVisible);
          setError(null);
        },
      }}
    />
  );
}
