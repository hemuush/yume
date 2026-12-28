import type { PaymentMode } from '@/types';

const PAYMENT_MODES: readonly PaymentMode[] = ['upi', 'cash', 'debit', 'credit', 'bank_transfer', 'other'];

export const isPaymentMode = (value: unknown): value is PaymentMode =>
  PAYMENT_MODES.some((mode) => mode === value);
