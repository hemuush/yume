import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Transaction, Account } from '@/types';
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: mockHide, toggleHideAmounts: jest.fn() }),
}));
const mockRefund = { value: null as any };
jest.mock('@/db/refundTracking', () => ({
  getExpectedRefund: jest.fn(async () => mockRefund.value),
  refundCandidates: jest.fn(async () => []),
  expectRefund: jest.fn(async () => {}),
  receiveRefund: jest.fn(async () => {}),
  closeExpectedRefund: jest.fn(async () => {}),
  undoRefundReceipt: jest.fn(async () => {}),
}));
jest.mock('@/components/AmountField', () => ({
  AmountField: (p: { label: string }) =>
    require('react').createElement(require('react-native').View, { testID: p.label, ...p }),
}));
jest.mock('@/components/DateField', () => ({
  DateField: (p: object) => require('react').createElement(require('react-native').View, p),
}));
import { RefundTracker } from './RefundTracker';
import { expectRefund, getExpectedRefund, receiveRefund } from '@/db/refundTracking';
const transaction = {
  id: 'purchase',
  type: 'expense',
  amountMinor: 100000,
  accountId: 'bank',
  date: '2026-10-01',
} as Transaction;
const accounts = [{ id: 'bank', name: 'Bank', type: 'bank', currency: 'INR' }] as Account[];
async function render(request?: { sequence: number; mode: 'expect' | 'receive' }) {
  let tree!: ReactTestRenderer;
  const changed = jest.fn();
  await act(async () => {
    tree = create(
      <RefundTracker transaction={transaction} accounts={accounts} onChanged={changed} request={request} />
    );
  });
  return { tree, changed };
}
const press = (tree: ReactTestRenderer, title: string) =>
  tree.root.find((n) => n.props.title === title && typeof n.props.onPress === 'function');
beforeEach(() => {
  mockRefund.value = null;
  jest.clearAllMocks();
});
it('records an expectation through a separate action rather than receiving money', async () => {
  const { tree, changed } = await render({ sequence: 1, mode: 'expect' });
  await act(async () =>
    tree.root.findByProps({ testID: 'Expected refund amount' }).props.onChangeText('500')
  );
  await act(async () => press(tree, 'Save').props.onPress());
  expect(expectRefund).toHaveBeenCalledWith('purchase', 50000, null);
  expect(receiveRefund).not.toHaveBeenCalled();
  expect(changed).toHaveBeenCalledTimes(1);
  await act(async () => tree.unmount());
});
it('records a partial receipt in the selected account', async () => {
  mockRefund.value = {
    id: 'e1',
    expectedMinor: 100000,
    receivedMinor: 0,
    remainingMinor: 100000,
    dueDate: null,
    closed: false,
    receipts: [],
  };
  const { tree } = await render();
  await act(async () =>
    tree.root
      .find(
        (n) => n.props.accessibilityLabel === 'Record money received' && typeof n.props.onPress === 'function'
      )
      .props.onPress()
  );
  await act(async () => tree.root.findByProps({ testID: 'Refund received' }).props.onChangeText('100'));
  await act(async () => press(tree, 'Record refund').props.onPress());
  expect(receiveRefund).toHaveBeenCalledWith(
    'purchase',
    expect.objectContaining({ amountMinor: 10000, accountId: 'bank' })
  );
  await act(async () => tree.unmount());
});
it('does not put a refund on an archived account: one has to be chosen', async () => {
  mockRefund.value = {
    id: 'e1',
    expectedMinor: 100000,
    receivedMinor: 0,
    remainingMinor: 100000,
    dueDate: null,
    closed: false,
    receipts: [],
  };
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <RefundTracker
        transaction={transaction}
        accounts={
          [
            { ...accounts[0], archived: true },
            { ...accounts[0], id: 'cash', name: 'Cash' },
          ] as Account[]
        }
        onChanged={jest.fn()}
        request={{ sequence: 1, mode: 'receive' }}
      />
    );
  });
  await act(async () => tree.root.findByProps({ testID: 'Refund received' }).props.onChangeText('100'));
  await act(async () => press(tree, 'Record refund').props.onPress());
  expect(receiveRefund).not.toHaveBeenCalled();
  await act(async () =>
    tree.root.find((n) => n.props.label === 'Cash' && typeof n.props.onPress === 'function').props.onPress()
  );
  await act(async () => press(tree, 'Record refund').props.onPress());
  expect(receiveRefund).toHaveBeenCalledWith('purchase', expect.objectContaining({ accountId: 'cash' }));
  await act(async () => tree.unmount());
});
it('cancels expectation edits without creating or receiving money', async () => {
  const { tree, changed } = await render({ sequence: 1, mode: 'expect' });
  await act(async () =>
    tree.root.findByProps({ testID: 'Expected refund amount' }).props.onChangeText('500')
  );
  await act(async () => press(tree, 'Cancel').props.onPress());
  expect(tree.toJSON()).toBeNull();
  expect(expectRefund).not.toHaveBeenCalled();
  expect(receiveRefund).not.toHaveBeenCalled();
  expect(changed).not.toHaveBeenCalled();
  await act(async () => tree.unmount());
});

it('draws nothing for a purchase with no refund, even while looking, and opens on request', async () => {
  let tree!: ReactTestRenderer;
  const base = { transaction, accounts, onChanged: jest.fn() };
  act(() => {
    tree = create(<RefundTracker {...base} />);
  });
  expect(tree.toJSON()).toBeNull();
  await act(async () => {});
  expect(tree.toJSON()).toBeNull();
  expect(tree.root.findAllByProps({ testID: 'Expected refund amount' })).toHaveLength(0);
  await act(async () => {
    tree.update(<RefundTracker {...base} request={{ sequence: 1, mode: 'expect' }} />);
  });
  expect(tree.root.findAllByProps({ testID: 'Expected refund amount' }).length).toBeGreaterThan(0);
  await act(async () => press(tree, 'Cancel').props.onPress());
  expect(tree.root.findAllByProps({ testID: 'Expected refund amount' })).toHaveLength(0);
  act(() => tree.unmount());
});
it('opens receipt recording for an existing expectation without creating another refund', async () => {
  mockRefund.value = {
    id: 'e1',
    expectedMinor: 100000,
    receivedMinor: 0,
    remainingMinor: 100000,
    dueDate: null,
    closed: false,
    receipts: [],
  };
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <RefundTracker
        transaction={transaction}
        accounts={accounts}
        onChanged={jest.fn()}
        request={{ sequence: 1, mode: 'receive' }}
      />
    );
  });
  expect(tree.root.findAllByProps({ testID: 'Refund received' }).length).toBeGreaterThan(0);
  expect(expectRefund).not.toHaveBeenCalled();
  expect(receiveRefund).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it('reports a refresh failure as saved and clears the receipt amount instead of inviting a second receipt', async () => {
  mockRefund.value = {
    id: 'e1',
    expectedMinor: 100000,
    receivedMinor: 0,
    remainingMinor: 100000,
    dueDate: null,
    closed: false,
    receipts: [],
  };
  const changed = jest.fn(() => {
    throw new Error('refresh failed');
  });
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <RefundTracker
        transaction={transaction}
        accounts={accounts}
        onChanged={changed}
        request={{ sequence: 1, mode: 'receive' }}
      />
    );
  });
  try {
    act(() => tree.root.findByProps({ testID: 'Refund received' }).props.onChangeText('100'));
    await act(async () => {
      await press(tree, 'Record refund').props.onPress();
    });
    expect(receiveRefund).toHaveBeenCalledTimes(1);
    expect(tree.root.findByProps({ testID: 'Refund received' }).props.value).toBe('');
    expect(JSON.stringify(tree.toJSON())).toContain('Saved. Couldn’t refresh');
  } finally {
    act(() => tree.unmount());
  }
});

it('keeps a receipt draft and skips refresh when the write itself fails', async () => {
  mockRefund.value = {
    id: 'e1',
    expectedMinor: 100000,
    receivedMinor: 0,
    remainingMinor: 100000,
    dueDate: null,
    closed: false,
    receipts: [],
  };
  jest.mocked(receiveRefund).mockRejectedValueOnce(new Error('write failed'));
  const { tree, changed } = await render();
  try {
    act(() =>
      tree.root
        .find(
          (n) =>
            n.props.accessibilityLabel === 'Record money received' && typeof n.props.onPress === 'function'
        )
        .props.onPress()
    );
    act(() => tree.root.findByProps({ testID: 'Refund received' }).props.onChangeText('100'));
    await act(async () => {
      await press(tree, 'Record refund').props.onPress();
    });
    expect(tree.root.findByProps({ testID: 'Refund received' }).props.value).toBe('100');
    expect(changed).not.toHaveBeenCalled();
  } finally {
    act(() => tree.unmount());
  }
});
it('starts the receipt on all that is still expected', async () => {
  mockRefund.value = {
    id: 'e1',
    expectedMinor: 100000,
    receivedMinor: 25050,
    remainingMinor: 74950,
    dueDate: null,
    closed: false,
    receipts: [],
  };
  const { tree } = await render({ sequence: 1, mode: 'receive' });
  expect(tree.root.findByProps({ testID: 'Refund received' }).props.value).toBe('749.5');
  await act(async () => press(tree, 'Record refund').props.onPress());
  expect(receiveRefund).toHaveBeenCalledWith('purchase', expect.objectContaining({ amountMinor: 74950 }));
  await act(async () => tree.unmount());
});

it('leaves an open edit for the receipt form when money received is asked for', async () => {
  mockRefund.value = {
    id: 'e1',
    expectedMinor: 100000,
    receivedMinor: 0,
    remainingMinor: 100000,
    dueDate: null,
    closed: false,
    receipts: [],
  };
  const { tree, changed } = await render({ sequence: 1, mode: 'expect' });
  expect(tree.root.findAllByProps({ testID: 'Refund received' })).toHaveLength(0);
  await act(async () =>
    tree.update(
      <RefundTracker
        transaction={transaction}
        accounts={accounts}
        onChanged={changed}
        request={{ sequence: 2, mode: 'receive' }}
      />
    )
  );
  expect(tree.root.findAllByProps({ testID: 'Expected refund amount' })).toHaveLength(0);
  // A blank amount asks for one; it is not told to receive less.
  act(() => tree.root.findByProps({ testID: 'Refund received' }).props.onChangeText(''));
  await act(async () => press(tree, 'Record refund').props.onPress());
  expect(receiveRefund).not.toHaveBeenCalled();
  expect(JSON.stringify(tree.toJSON())).toContain('Enter the amount that came back');
  await act(async () => tree.unmount());
});

it('says there is nothing to record once all of the price has come back', async () => {
  mockRefund.value = {
    id: 'e1',
    expectedMinor: 100000,
    receivedMinor: 100000,
    remainingMinor: 0,
    dueDate: null,
    closed: false,
    receipts: [],
  };
  const { tree } = await render({ sequence: 1, mode: 'receive' });
  expect(tree.root.findAllByProps({ testID: 'Refund received' })).toHaveLength(0);
  expect(JSON.stringify(tree.toJSON())).toContain('has come back');
  await act(async () => tree.unmount());
});

it('records money received for a purchase with nothing expected, once', async () => {
  const { tree } = await render({ sequence: 1, mode: 'receive' });
  expect(tree.root.findByProps({ testID: 'Refund received' }).props.value).toBe('1000');
  act(() => tree.root.findByProps({ testID: 'Refund received' }).props.onChangeText('400'));
  mockRefund.value = {
    id: 'e1',
    expectedMinor: 40000,
    receivedMinor: 40000,
    remainingMinor: 0,
    dueDate: null,
    closed: false,
    receipts: [],
  };
  await act(async () => press(tree, 'Record refund').props.onPress());
  expect(receiveRefund).toHaveBeenCalledWith(
    'purchase',
    expect.objectContaining({ amountMinor: 40000, receivedNow: true })
  );
  // The form closes with the save, so the same refund isn't one tap from being saved again.
  expect(tree.root.findAllByProps({ testID: 'Refund received' })).toHaveLength(0);
  await act(async () => tree.unmount());
});

it('starts blank and names no figure for a hidden purchase', async () => {
  mockHide = true;
  mockRefund.value = {
    id: 'e1',
    expectedMinor: 40000,
    receivedMinor: 40000,
    remainingMinor: 0,
    dueDate: null,
    closed: false,
    receipts: [],
  };
  let tree!: ReactTestRenderer;
  try {
    await act(async () => {
      tree = create(
        <RefundTracker
          sensitive
          transaction={transaction}
          accounts={accounts}
          onChanged={jest.fn()}
          request={{ sequence: 1, mode: 'receive' }}
        />
      );
    });
    expect(tree.root.findByProps({ testID: 'Refund received' }).props.value).toBe('');
    expect(JSON.stringify(tree.toJSON())).not.toMatch(/₹\s?\d/);
  } finally {
    mockHide = false;
    act(() => tree.unmount());
  }
});

it('says when it could not be looked up, and records nothing on a guess', async () => {
  jest.mocked(getExpectedRefund).mockRejectedValueOnce(new Error('database is locked'));
  const { tree } = await render({ sequence: 1, mode: 'receive' });
  const said = JSON.stringify(tree.toJSON());
  expect(said).toContain('database is locked');
  expect(said).toContain('open it again to retry');
  expect(tree.root.findAllByProps({ testID: 'Refund received' })).toHaveLength(0);
  await act(async () => tree.unmount());
});
