import { clampSpin, foldAngle, frontShowing, MAX_SPIN, restAngle } from './flickSpin';

describe('flickSpin', () => {
  it('rests on the nearer face for a slow drag, and further on for a fast flick', () => {
    expect(restAngle(50, 0, 180)).toBe(0);
    expect(restAngle(100, 0, 180)).toBe(180);
    expect(restAngle(-30, -100, 180)).toBe(0);
    expect(restAngle(60, 1200, 180)).toBe(360);
    expect(restAngle(60, 1200, 360)).toBe(360);
  });

  it('caps a throw and folds angles so turns do not add up', () => {
    expect(clampSpin(99999)).toBe(MAX_SPIN);
    expect(clampSpin(-99999)).toBe(-MAX_SPIN);
    expect(foldAngle(-180)).toBe(180);
    expect(foldAngle(720)).toBe(0);
  });

  it('says which face is toward the viewer', () => {
    expect(frontShowing(0, 0)).toBe(true);
    expect(frontShowing(0, 180)).toBe(false);
    expect(frontShowing(180, 180)).toBe(true);
    expect(frontShowing(0, 360)).toBe(true);
  });
});
