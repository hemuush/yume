import { styles as budgets } from '@/features/budgets/budgets.styles';
import { styles as categories } from '@/features/categories/categories.styles';
import { styles as goals } from '@/features/goals/goals.styles';
import { softShadow } from './screenStyles';
import { applyScheme } from '@/theme/scheme';

afterEach(() => applyScheme('light'));

describe('softShadow', () => {
  it('lifts a card a little in light mode', () => {
    applyScheme('light');
    expect(softShadow()).toMatchObject({ elevation: 1, shadowOpacity: 0.05 });
  });

  it('leaves dark cards flat', () => {
    applyScheme('dark');
    expect(softShadow()).toEqual({});
  });
});

it.each(['light', 'dark'] as const)('applies list spacing once in %s mode', (mode) => {
  applyScheme(mode);
  for (const styles of [budgets, categories]) {
    expect(styles.errorBanner).toEqual(goals.errorBanner);
    expect(styles.errorDetail).toEqual(goals.errorDetail);
  }
});
