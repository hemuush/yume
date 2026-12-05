jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
import { pagerDirection, PAGER_STEP_PX } from './useSwipePager';

describe('pagerDirection', () => {
  it('goes back for a long enough drag to the right and forward for one to the left', () => {
    expect(pagerDirection(PAGER_STEP_PX + 1, true, true)).toBe(-1);
    expect(pagerDirection(-(PAGER_STEP_PX + 1), true, true)).toBe(1);
  });

  it('stays for a short drag', () => {
    expect(pagerDirection(PAGER_STEP_PX - 1, true, true)).toBe(0);
    expect(pagerDirection(-(PAGER_STEP_PX - 1), true, true)).toBe(0);
  });

  it('does not go past the newest or the oldest page', () => {
    expect(pagerDirection(-200, true, false)).toBe(0);
    expect(pagerDirection(200, false, true)).toBe(0);
  });
});
