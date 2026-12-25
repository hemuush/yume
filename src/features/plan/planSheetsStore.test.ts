/** Which of Plan's sheets are open, and the payment lookup that opens one: one thing open at a time, newest request only. */
const mockContext = jest.fn();
jest.mock('@/db/loans', () => ({ getLoanPaymentContext: (id: string) => mockContext(id) }));
const mockAlert = jest.fn();
jest.mock('@/components/AppDialog', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));

import { createPlanSheets } from './planSheetsStore';

const context = { installment: { id: 'i1' }, direction: 'borrowed', account: null, categoryId: null };
beforeEach(() => {
  mockContext.mockReset();
  mockAlert.mockReset();
});

it('starts with everything closed', () => {
  expect(createPlanSheets().get()).toEqual({
    detail: null,
    paying: null,
  });
});

it('opens a detail and closes it', () => {
  const sheets = createPlanSheets();
  sheets.openDetail('rule', 'r1');
  expect(sheets.get().detail).toEqual({ kind: 'rule', id: 'r1' });
  sheets.closeDetail();
  expect(sheets.get().detail).toBeNull();
});

it('tells subscribers on every change, and stops once they unsubscribe', () => {
  const sheets = createPlanSheets();
  const listener = jest.fn();
  const off = sheets.subscribe(listener);
  sheets.openDetail('rule', 'r1');
  sheets.closeDetail();
  expect(listener).toHaveBeenCalledTimes(2);
  off();
  sheets.openDetail('rule', 'r1');
  expect(listener).toHaveBeenCalledTimes(2);
});

describe('paying an installment from Coming up', () => {
  it('puts any detail away, then opens the payment once its account and category are known', async () => {
    mockContext.mockResolvedValue(context);
    const sheets = createPlanSheets();
    sheets.openDetail('loan', 'l1');
    const paying = sheets.payEmi('l1');
    expect(sheets.get().detail).toBeNull();
    await paying;
    expect(mockContext).toHaveBeenCalledWith('l1');
    expect(sheets.get().paying).toBe(context);
    sheets.closePaying();
    expect(sheets.get().paying).toBeNull();
  });

  it('says so when nothing is due, and when the lookup fails', async () => {
    const sheets = createPlanSheets();
    mockContext.mockResolvedValueOnce(null);
    await sheets.payEmi('l1');
    expect(mockAlert).toHaveBeenCalledWith('Nothing to pay', expect.stringContaining('no instalment'));
    mockContext.mockRejectedValueOnce(new Error('db locked'));
    await sheets.payEmi('l1');
    expect(mockAlert).toHaveBeenLastCalledWith('Couldn’t open the payment', 'db locked');
    expect(sheets.get().paying).toBeNull();
  });

  it('takes a second tap for nothing while the first is looking up', async () => {
    let finish!: (c: unknown) => void;
    mockContext.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const sheets = createPlanSheets();
    const first = sheets.payEmi('l1');
    await sheets.payEmi('l2');
    expect(mockContext).toHaveBeenCalledTimes(1);
    finish(context);
    await first;
    expect(sheets.get().paying).toBe(context);
  });

  it('never covers a detail opened after it, however slow the lookup', async () => {
    let finish!: (c: unknown) => void;
    mockContext.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const sheets = createPlanSheets();
    const paying = sheets.payEmi('l1');
    sheets.openDetail('rule', 'r1');
    finish(context);
    await paying;
    expect(sheets.get().paying).toBeNull();
    expect(sheets.get().detail).toEqual({ kind: 'rule', id: 'r1' });
    // And a new payment is accepted straight away.
    mockContext.mockResolvedValue(context);
    await sheets.payEmi('l1');
    expect(sheets.get().paying).toBe(context);
  });

  it('drops a lookup still in flight when Plan is left', async () => {
    let finish!: (c: unknown) => void;
    mockContext.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const sheets = createPlanSheets();
    const paying = sheets.payEmi('l1');
    sheets.cancelPayment();
    finish(context);
    await paying;
    expect(sheets.get().paying).toBeNull();
  });
});
