import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { getSplitParts } from '@/db/splits';
import type { Transaction } from '@/types';
import { SplitPaymentCard } from './SplitPaymentCard';

jest.mock('@/db/splits', () => ({ getSplitParts: jest.fn() }));
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: false }) }));

const part = {
  id: 'a',
  splitId: 's',
  accountId: 'x',
  categoryId: null,
  amountMinor: 10000,
} as unknown as Transaction;
const show = async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <SplitPaymentCard tx={part} accounts={[]} categoriesById={new Map()} sensitive={() => false} />
    );
  });
  return JSON.stringify(tree.toJSON());
};

it('says it is part of a split when the other parts can’t be read, instead of looking like the whole payment', async () => {
  (getSplitParts as jest.Mock).mockRejectedValueOnce(new Error('disk'));
  expect(await show()).toContain('Couldn’t load the other parts');
});

it('shows every part when they load', async () => {
  (getSplitParts as jest.Mock).mockResolvedValueOnce([part, { ...part, id: 'b', amountMinor: 5000 }]);
  const shown = await show();
  expect(shown).toContain('split');
  expect(shown).not.toContain('Couldn’t load');
});
