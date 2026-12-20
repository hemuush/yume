import { renderHook } from '@/test-support/renderHook';
import { useTabScrollToTop } from './useTabScrollToTop';

let mockReduce = false;
let mockReselect: () => void;
jest.mock('./useReduceMotion', () => ({ useReduceMotion: () => mockReduce }));
jest.mock('expo-router', () => ({
  useScrollToTop: (target: { current: { scrollToTop: () => void } }) => {
    mockReselect = target.current.scrollToTop;
  },
}));

it.each(['scrollTo', 'scrollToOffset'] as const)('respects live motion changes for %s', (method) => {
  mockReduce = false;
  const scroll = jest.fn();
  const ref = { current: method === 'scrollTo' ? { scrollTo: scroll } : { scrollToOffset: scroll } };
  const hook = renderHook(() => useTabScrollToTop(ref));
  const position = method === 'scrollTo' ? { y: 0 } : { offset: 0 };
  mockReselect();
  expect(scroll).toHaveBeenLastCalledWith({ ...position, animated: true });
  mockReduce = true;
  hook.rerender(undefined);
  mockReselect();
  expect(scroll).toHaveBeenLastCalledWith({ ...position, animated: false });
  hook.unmount();
});
