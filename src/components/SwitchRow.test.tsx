import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Animated, Text } from 'react-native';
import { SwitchRow } from './SwitchRow';
import { ToggleSwitch } from './ToggleSwitch';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

let mockReduce = false;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduce }));
describe('SwitchRow', () => {
  it('shows the setting, what it does and a switch labelled with the title', () => {
    const onChange = jest.fn();
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <SwitchRow title="Track its value" hint="Update what it is worth." value onChange={onChange} />
      );
    });
    const shown = tree.root.findAllByType(Text).map((t) => t.props.children);
    expect(shown).toEqual(['Track its value', 'Update what it is worth.']);
    const toggle = tree.root.findByType(ToggleSwitch);
    expect(toggle.props.accessibilityLabel).toBe('Track its value');
    expect(toggle.props.value).toBe(true);
    act(() => toggle.props.onChange(false));
    expect(onChange).toHaveBeenCalledWith(false);
    act(() => tree.unmount());
  });

  it('can be a title alone, with fuller words for a screen reader', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <SwitchRow
          title="Expected by a date"
          accessibilityLabel="Expected refund date"
          value={false}
          onChange={jest.fn()}
        />
      );
    });
    expect(tree.root.findAllByType(Text).map((t) => t.props.children)).toEqual(['Expected by a date']);
    expect(tree.root.findByType(ToggleSwitch).props.accessibilityLabel).toBe('Expected refund date');
    act(() => tree.unmount());
  });
});

it('animates only a changed switch and stops on reduced motion', () => {
  const stop = jest.fn();
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({ start: jest.fn(), stop, reset: jest.fn() });
  const row = (value: boolean) => (
    <ToggleSwitch accessibilityLabel="Alerts" value={value} onChange={jest.fn()} />
  );
  let tree!: ReactTestRenderer;
  try {
    act(() => {
      tree = create(row(true));
    });
    expect(timing).not.toHaveBeenCalled();
    act(() => tree.update(row(false)));
    expect(timing).toHaveBeenCalledTimes(1);
    mockReduce = true;
    act(() => tree.update(row(true)));
    expect(stop).toHaveBeenCalled();
    mockReduce = false;
    act(() => tree.update(row(true)));
    expect(timing).toHaveBeenCalledTimes(1);
  } finally {
    mockReduce = false;
    act(() => tree?.unmount());
    timing.mockRestore();
  }
});
