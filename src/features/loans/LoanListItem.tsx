import { Fragment, memo } from 'react';
import { MovingRow } from '@/components/MovingRow';
import type { LoanProgress } from '@/db/loans';
import type { Loan } from '@/types';
import { LoanCard } from './LoanCard';
import { LoanTile } from './LoanTile';

/** One loan's card in the list. It compares its props by identity, so a reload redraws only the loans that changed. */
export const LoanListItem = memo(function LoanListItem({
  loan,
  hue,
  progress,
  onOpen,
  onPay,
  compact,
  divider,
  nextPayment,
  tile,
}: {
  loan: Loan;
  hue: string;
  progress: LoanProgress | undefined;
  onOpen: (loan: Loan) => void;
  onPay: (loan: Loan) => void;
  compact?: boolean;
  divider?: boolean;
  nextPayment?: boolean;
  /** The Loans screen's own shapes (LoanTile); without it the loan is a LoanCard. */
  tile?: 'card' | 'row';
}) {
  if (tile)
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
  const RowContainer = compact ? Fragment : MovingRow;
  return (
    <RowContainer>
      <LoanCard
        compact={compact}
        divider={divider}
        nextPayment={nextPayment}
        loan={loan}
        hue={hue}
        progress={progress}
        onPress={() => onOpen(loan)}
        onPay={() => onPay(loan)}
      />
    </RowContainer>
  );
});
