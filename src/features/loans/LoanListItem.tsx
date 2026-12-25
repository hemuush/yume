import { memo } from 'react';
import type { LoanProgress } from '@/db/loans';
import type { Loan } from '@/types';
import { LoanTile } from './LoanTile';

/** One open loan in the list. It compares its props by identity, so a reload redraws only the loans that changed. */
export const LoanListItem = memo(function LoanListItem({
  loan,
  hue,
  progress,
  onOpen,
  onPay,
  divider,
  tile,
}: {
  loan: Loan;
  hue: string;
  progress: LoanProgress | undefined;
  onOpen: (loan: Loan) => void;
  onPay: (loan: Loan) => void;
  divider?: boolean;
  /** Which of LoanTile's shapes it takes. */
  tile: 'card' | 'row';
}) {
  return (
    <LoanTile
      variant={tile}
      divider={divider}
      loan={loan}
      hue={hue}
      progress={progress}
      onPress={() => onOpen(loan)}
      onPay={() => onPay(loan)}
    />
  );
});
