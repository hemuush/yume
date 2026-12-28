import { initialOf } from './initial';

describe('initialOf', () => {
  it('is the first letter as a capital', () => {
    expect(initialOf(' suu')).toBe('S');
    expect(initialOf('रवि')).toBe('र');
  });

  it('keeps an emoji whole, however many units it is made of', () => {
    expect(initialOf('🌸 Suu')).toBe('🌸');
    expect(initialOf('👩🏽‍💻Asha')).toBe('👩🏽‍💻');
    expect(initialOf('🇮🇳 Ravi')).toBe('🇮🇳');
  });

  it('is empty for no name', () => {
    expect(initialOf(null)).toBe('');
    expect(initialOf('  ')).toBe('');
  });
});
