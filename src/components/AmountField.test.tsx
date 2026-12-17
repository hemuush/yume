/**
 * AmountField: numbers are typed on Yume's own pad docked under the content, not the phone keyboard.
 * Focus opens the pad, its keys edit the text, blur or Done closes it.
 */
import { useState } from 'react';
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { BackHandler, Keyboard, TextInput, View } from 'react-native';

import { KeyboardController } from 'react-native-keyboard-controller';

jest.mock('react-native-keyboard-controller', () => ({
  KeyboardController: { isVisible: jest.fn(() => false), dismiss: jest.fn() },
}));

jest.setTimeout(30000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import { AmountField, AmountPadDock } from './AmountField';

function Harness({
  decimal,
  maxLength,
  initial = '',
}: {
  decimal?: boolean;
  maxLength?: number;
  initial?: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <AmountPadDock>
      {() => (
        <AmountField
          label="Amount"
          value={value}
          onChangeText={setValue}
          placeholder="0.00"
          decimal={decimal}
          maxLength={maxLength}
        />
      )}
    </AmountPadDock>
  );
}

async function render(props: React.ComponentProps<typeof Harness> = {}) {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<Harness {...props} />);
  });
  return tree;
}

const input = (tree: ReactTestRenderer) =>
  tree.root.find((n) => typeof n.type === 'string' && n.props.placeholder === '0.00');
const keyOf = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function');
const press = async (tree: ReactTestRenderer, label: string) => {
  await act(async () => {
    keyOf(tree, label)[0].props.onPress();
  });
};
const focus = async (tree: ReactTestRenderer) => {
  await act(async () => {
    input(tree).props.onFocus({});
  });
};

describe('AmountField', () => {
  it.each([true, false])('waits for keyboard dismissal and respects remaining focus (%s)', async (stay) => {
    const tree = await render();
    let finish!: () => void;
    jest.mocked(KeyboardController.isVisible).mockReturnValueOnce(true);
    jest.mocked(KeyboardController.dismiss).mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      })
    );
    await focus(tree);
    expect(KeyboardController.dismiss).toHaveBeenCalledWith({ keepFocus: true, animated: false });
    expect(keyOf(tree, '7')).toHaveLength(0);
    if (!stay)
      await act(async () => {
        input(tree).props.onBlur({});
      });
    await act(async () => finish());
    expect(keyOf(tree, '7').length > 0).toBe(stay);
    await act(async () => tree.unmount());
  });

  it('keeps the phone keyboard closed', async () => {
    const tree = await render();
    expect(input(tree).props.showSoftInputOnFocus).toBe(false);
  });

  it('docks the pad on focus and takes it away on blur', async () => {
    const tree = await render();
    expect(keyOf(tree, '7')).toHaveLength(0);
    await focus(tree);
    expect(keyOf(tree, '7').length).toBeGreaterThan(0);
    await act(async () => {
      input(tree).props.onBlur({});
    });
    expect(keyOf(tree, '7')).toHaveLength(0);
  });

  it('takes the pad away when the phone keyboard comes up for a text field', async () => {
    let onShow = () => {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((_e: string, cb: () => void) => {
      onShow = cb;
      return { remove: () => {} };
    }) as never);
    const tree = await render();
    await focus(tree);
    expect(keyOf(tree, '7').length).toBeGreaterThan(0);
    await act(async () => onShow());
    expect(keyOf(tree, '7')).toHaveLength(0);
  });

  it('handles Android Back only while the full-screen pad is visible', async () => {
    const remove = jest.fn();
    const listen = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    try {
      const tree = await render();
      expect(listen).not.toHaveBeenCalled();
      await focus(tree);
      expect(listen.mock.calls.at(-1)?.[1]({ type: 'hardwareBackPress', timeStamp: 0 })).toBe(true);
      expect(dismiss).toHaveBeenCalled();
      act(() => input(tree).props.onBlur({}));
      expect(remove).toHaveBeenCalled();
    } finally {
      listen.mockRestore();
      dismiss.mockRestore();
    }
  });

  it('keeps every digit when several taps arrive before the next render', async () => {
    const tree = await render();
    await focus(tree);
    act(() => {
      for (const key of ['1', '2', 'decimal point', '3', '4', 'delete', '5']) {
        keyOf(tree, key)[0].props.onPress();
      }
    });
    expect(input(tree).props.value).toBe('12.35');
  });

  it('types digits and a decimal point, and backspaces', async () => {
    const tree = await render();
    await focus(tree);
    for (const k of ['1', '2', 'decimal point', '5']) await press(tree, k);
    expect(input(tree).props.value).toBe('12.5');
    await press(tree, 'delete');
    expect(input(tree).props.value).toBe('12.');
  });

  it('continues from what the field already holds', async () => {
    const tree = await render({ initial: '450' });
    await focus(tree);
    await press(tree, '0');
    expect(input(tree).props.value).toBe('4500');
  });

  it('clears the whole amount on a long press of backspace', async () => {
    const tree = await render({ initial: '4500' });
    await focus(tree);
    await act(async () => {
      keyOf(tree, 'delete')[0].props.onLongPress();
    });
    expect(input(tree).props.value).toBe('');
  });

  it('has no decimal point for whole numbers', async () => {
    const tree = await render({ decimal: false });
    await focus(tree);
    expect(keyOf(tree, 'decimal point')).toHaveLength(0);
    for (const k of ['6', '0']) await press(tree, k);
    expect(input(tree).props.value).toBe('60');
  });

  it('stops at maxLength', async () => {
    const tree = await render({ maxLength: 2, decimal: false });
    await focus(tree);
    for (const k of ['1', '2', '3']) await press(tree, k);
    expect(input(tree).props.value).toBe('12');
    await press(tree, 'delete');
    expect(input(tree).props.value).toBe('1');
  });

  it('closes the pad with Done', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    const tree = await render();
    await focus(tree);
    await act(async () => {
      tree.root
        .find((n) => n.props.title === 'Done' && typeof n.props.onPress === 'function')
        .props.onPress();
    });
    expect(dismiss).toHaveBeenCalled();
  });

  it('cancels the pending scroll when the sheet goes away', async () => {
    jest.useFakeTimers();
    const set = jest.spyOn(globalThis, 'setTimeout');
    const clear = jest.spyOn(globalThis, 'clearTimeout');
    try {
      const tree = await render();
      await focus(tree);
      const call = set.mock.calls.findIndex(([, ms]) => ms === 120);
      expect(call).toBeGreaterThanOrEqual(0);
      const timerId = set.mock.results[call].value;
      await act(async () => {
        tree.unmount();
      });
      expect(clear).toHaveBeenCalledWith(timerId);
    } finally {
      set.mockRestore();
      clear.mockRestore();
      jest.useRealTimers();
    }
  });

  it('falls back to a numeric keyboard outside a host', async () => {
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(<AmountField label="Amount" value="" onChangeText={() => {}} placeholder="0.00" />);
    });
    expect(input(tree).props.keyboardType).toBe('decimal-pad');
  });
});

describe('AmountField · Next', () => {
  /** Two amount fields under one pad, the lower one first in the tree: the pad must go by position, not by mount order. */
  async function twoFields() {
    const spy = jest.spyOn((TextInput as unknown as { prototype: { focus: () => void } }).prototype, 'focus');
    function Two() {
      const [a, setA] = useState('');
      const [b, setB] = useState('');
      return (
        <AmountPadDock>
          {() => (
            <>
              <AmountField label="Lower" value={b} onChangeText={setB} placeholder="lower" />
              <AmountField label="Upper" value={a} onChangeText={setA} placeholder="upper" />
            </>
          )}
        </AmountPadDock>
      );
    }
    // Each field's wrapper reports where it sits on screen: "Lower" under "Upper".
    jest
      .spyOn((View as unknown as { prototype: { measureInWindow: () => void } }).prototype, 'measureInWindow')
      .mockImplementation(function (
        this: { props: { children?: { props?: { label?: string } } } },
        ...args: unknown[]
      ) {
        (args[0] as (x: number, y: number) => void)(
          0,
          this.props.children?.props?.label === 'Lower' ? 300 : 100
        );
      } as never);
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(<Two />);
    });
    const focused = () =>
      spy.mock.instances.map(
        (instance) => (instance as unknown as { props: { placeholder: string } }).props.placeholder
      );
    return { tree, focused };
  }
  const titled = (tree: ReactTestRenderer, title: string) =>
    tree.root.findAll((n) => n.props.title === title && typeof n.props.onPress === 'function');
  const field = (tree: ReactTestRenderer, placeholder: string) =>
    tree.root.find((n) => typeof n.type === 'string' && n.props.placeholder === placeholder);
  const pressNext = async (tree: ReactTestRenderer) => {
    await act(async () => titled(tree, 'Next')[0].props.onPress());
    await act(async () => {}); // the fields are measured before one is picked
  };

  it('offers Next only when the page has more than one amount field', async () => {
    const single = await render();
    await focus(single);
    expect(titled(single, 'Next')).toHaveLength(0);
    const { tree } = await twoFields();
    await act(async () => field(tree, 'lower').props.onFocus({}));
    expect(titled(tree, 'Next').length).toBeGreaterThan(0);
  });

  it('ignores Next if focus changes before measurement completes', async () => {
    const { tree, focused } = await twoFields();
    await act(async () => field(tree, 'upper').props.onFocus({}));
    await act(async () => {
      titled(tree, 'Next')[0].props.onPress();
      field(tree, 'lower').props.onFocus({});
      field(tree, 'upper').props.onBlur({});
    });
    expect(focused()).toEqual([]);
    await press(tree, '7');
    expect(field(tree, 'lower').props.value).toBe('7');
  });

  it('moves down the page to the next field, whatever order they mounted in', async () => {
    const { tree, focused } = await twoFields();
    await act(async () => field(tree, 'upper').props.onFocus({}));
    await pressNext(tree);
    expect(focused()).toEqual(['lower']);
  });

  it('closes the pad when Next is pressed on the last field', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    const { tree, focused } = await twoFields();
    await act(async () => field(tree, 'lower').props.onFocus({}));
    await pressNext(tree);
    expect(dismiss).toHaveBeenCalled();
    expect(focused()).toEqual([]);
  });
});
