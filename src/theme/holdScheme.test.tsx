/** The colour mode waits while a form is open, so typed text is not lost to the redraw. */
import { Text, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { applyScheme, getScheme, holdScheme } from './scheme';
import { SchemeBoundary } from './SchemeBoundary';
import { useHoldScheme } from './useHoldScheme';

jest.mock('@/components/NavBarShade', () => ({ NavBarShade: () => null }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));

beforeEach(() => {
  jest.useFakeTimers();
  applyScheme('light');
});
afterEach(() => {
  act(() => jest.runOnlyPendingTimers());
  applyScheme('light');
  jest.useRealTimers();
});

function Form({ open }: { open: boolean }) {
  useHoldScheme(open);
  return open ? <TextInput defaultValue="" /> : <Text>closed</Text>;
}

it('waits for an open form, keeps its text, then changes once it closes', () => {
  let tree!: ReactTestRenderer;
  const screen = (open: boolean) => (
    <SchemeBoundary>
      <Form open={open} />
    </SchemeBoundary>
  );
  act(() => {
    tree = create(screen(true));
  });
  const input = () => tree.root.findByType(TextInput);
  const before = input().instance;
  act(() => {
    applyScheme('dark');
  });
  expect(getScheme()).toBe('light');
  expect(input().instance).toBe(before);
  act(() => tree.update(screen(false)));
  act(() => jest.runAllTimers());
  expect(getScheme()).toBe('dark');
  act(() => tree.unmount());
});

it('stays held when one form hands over to another, and forgets a change the phone took back', () => {
  const first = holdScheme();
  applyScheme('dark');
  first();
  const second = holdScheme();
  act(() => jest.runAllTimers());
  expect(getScheme()).toBe('light');
  applyScheme('light');
  second();
  act(() => jest.runAllTimers());
  expect(getScheme()).toBe('light');
});
