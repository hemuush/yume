import { renderHook } from '@/test-support/renderHook';
import { useHasChanged } from './useHasChanged';

it('is false on arrival and stays true once the value has changed, even back to the first one', () => {
  const hook = renderHook(useHasChanged, { initialProps: 'expense' });
  try {
    expect(hook.result.current).toBe(false);
    hook.rerender('expense');
    expect(hook.result.current).toBe(false);
    hook.rerender('income');
    expect(hook.result.current).toBe(true);
    hook.rerender('expense');
    expect(hook.result.current).toBe(true);
  } finally {
    hook.unmount();
  }
});
