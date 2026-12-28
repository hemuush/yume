import { stageForStreak } from './gardenGrowth';

describe('stageForStreak', () => {
  it('maps streak length to the right stage', () => {
    expect(stageForStreak(0)).toBe('seed');
    expect(stageForStreak(1)).toBe('sprout');
    expect(stageForStreak(2)).toBe('sprout');
    expect(stageForStreak(3)).toBe('sapling');
    expect(stageForStreak(6)).toBe('sapling');
    expect(stageForStreak(7)).toBe('bloom');
    expect(stageForStreak(30)).toBe('bloom');
  });

  it('never goes negative', () => {
    expect(stageForStreak(-3)).toBe('seed');
  });
});
