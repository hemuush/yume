import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ExpensePicker } from './ExpensePicker';
import { purchaseMatches, EXPENSE_PAGE_SIZE } from '@/db/wishlist';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScaleButton } from '@/components/ScaleButton';

jest.mock('@/db/wishlist', () => ({ purchaseMatches: jest.fn(), EXPENSE_PAGE_SIZE: 12 }));
jest.mock('@/components/PrimaryButton', () => ({ PrimaryButton: () => null }));
jest.mock('@/components/ScaleButton', () => ({ ScaleButton: () => null }));
jest.mock('@/components/Text', () => ({ Text: 'Text' }));
jest.mock('./wish.styles', () => ({ wishStyles: {} }));
jest.mock('@/lib/money', () => ({ formatMoneyExact: String }));
const lookup = jest.mocked(purchaseMatches);
const entries = Array.from({ length: EXPENSE_PAGE_SIZE + 1 }, (_, i) => ({
  date: '2026-01-01',
  rowNumber: 30 - i,
  id: String(i),
  amount: 100,
  label: 'Tea',
  account: 'Cash',
}));
let tree: ReactTestRenderer;
const onPick = jest.fn();
async function open() {
  await act(async () => {
    tree = create(<ExpensePicker selected={entries[0]} onPick={onPick} />);
  });
}
const buttons = () => tree.root.findAllByType(PrimaryButton);
const rows = () => tree.root.findAllByType(ScaleButton);
const tap = async (title: string) => {
  await act(async () => {
    buttons()
      .find((b) => b.props.title === title)!
      .props.onPress();
  });
};
beforeEach(() => {
  lookup.mockReset();
});
afterEach(() => {
  act(() => {
    tree?.unmount();
  });
});
it('does not offer an empty next page at the exact limit', async () => {
  lookup.mockResolvedValueOnce(entries.slice(0, -1));
  await open();
  expect(rows()).toHaveLength(EXPENSE_PAGE_SIZE);
  expect(buttons()).toHaveLength(0);
});
it('retries the same cursor and returns to the selected expense', async () => {
  lookup
    .mockResolvedValueOnce(entries)
    .mockRejectedValueOnce(new Error('Read failed'))
    .mockResolvedValueOnce(entries.slice(-1))
    .mockResolvedValueOnce(entries);
  await open();
  await tap('Older expenses');
  expect(JSON.stringify(tree.toJSON())).toContain('Read failed');
  await tap('Retry');
  for (const call of [2, 3])
    expect(lookup).toHaveBeenNthCalledWith(call, { date: '2026-01-01', rowNumber: 19 });
  expect(rows()).toHaveLength(1);
  rows()[0].props.onPress();
  expect(onPick).toHaveBeenCalledWith(entries[12]);
  await tap('Newer expenses');
  expect(rows()[0].props.accessibilityState.checked).toBe(true);
});
it('ignores a late older page after returning to newer expenses', async () => {
  let resolve!: (data: typeof entries) => void;
  lookup
    .mockResolvedValueOnce(entries)
    .mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    )
    .mockResolvedValueOnce(entries);
  await open();
  await tap('Older expenses');
  await tap('Newer expenses');
  await act(async () => {
    resolve(entries.slice(-1));
  });
  expect(rows()).toHaveLength(EXPENSE_PAGE_SIZE);
});

it('ignores an older page that fails after returning to newer expenses', async () => {
  let reject!: (error: Error) => void;
  lookup
    .mockResolvedValueOnce(entries)
    .mockImplementationOnce(
      () =>
        new Promise((_done, fail) => {
          reject = fail;
        })
    )
    .mockResolvedValueOnce(entries);
  await open();
  await tap('Older expenses');
  await tap('Newer expenses');
  await act(async () => {
    reject(new Error('Read failed'));
  });
  expect(rows()).toHaveLength(EXPENSE_PAGE_SIZE);
  expect(JSON.stringify(tree.toJSON())).not.toContain('Read failed');
});
