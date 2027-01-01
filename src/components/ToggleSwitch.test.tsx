import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { I18nManager, StyleSheet } from 'react-native';
import { ToggleSwitch } from './ToggleSwitch';

function knobShift(value: boolean) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<ToggleSwitch value={value} onChange={() => {}} accessibilityLabel="App lock" />);
  });
  const knob = tree.root
    .findAll((n) => typeof n.type === 'string')
    .map((n) => StyleSheet.flatten(n.props.style))
    .find((style) => style?.width === 18)!;
  const shift = knob.transform[0].translateX;
  act(() => tree.unmount());
  return shift;
}

describe('ToggleSwitch', () => {
  const rtl = I18nManager.isRTL;
  afterEach(() => {
    I18nManager.isRTL = rtl;
  });

  it('slides its knob toward the end of the track in either reading direction', () => {
    I18nManager.isRTL = false;
    expect(knobShift(false)).toBe(0);
    expect(knobShift(true)).toBe(18);
    I18nManager.isRTL = true;
    expect(knobShift(true)).toBe(-18);
  });
});
