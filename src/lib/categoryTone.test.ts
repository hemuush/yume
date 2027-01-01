/** A category's icon tile: a wash of its own colour with a deep glyph on it, readable for every colour offered, in both modes. */
import { CATEGORY_COLOR_PALETTE } from '@/constants/theme';
import { DEFAULT_CATEGORIES } from '@/constants/categories';
import { getPalette } from '@/theme/palette';
import { applyScheme } from '@/theme/scheme';
import { contrastRatio, hexToHsl } from './color';
import { categoryTone, chartColor } from './categoryTone';

const colours = [...new Set([...CATEGORY_COLOR_PALETTE, ...DEFAULT_CATEGORIES.map((c) => c.color)])];

afterEach(() => applyScheme('light'));

describe.each(['light', 'dark'] as const)('in %s mode', (mode) => {
  it('keeps the glyph readable on its tile for every colour a category can have', () => {
    applyScheme(mode);
    for (const color of colours) {
      const tone = categoryTone(color)!;
      expect({ color, ok: contrastRatio(tone.glyph, tone.fill) >= 4.5 }).toEqual({ color, ok: true });
    }
  });
});

it('is a pale wash in light mode and a deep one in dark', () => {
  applyScheme('light');
  const light = categoryTone('#FF9E7D')!;
  applyScheme('dark');
  const dark = categoryTone('#FF9E7D')!;
  const lightness = (hex: string) => hexToHsl(hex)[2];
  expect(lightness(light.fill)).toBeGreaterThan(80);
  expect(lightness(dark.fill)).toBeLessThan(40);
});

it('gives every hue the same weight on paper, none near black', () => {
  applyScheme('light');
  for (const color of colours) {
    const ratio = contrastRatio(categoryTone(color)!.glyph, categoryTone(color)!.fill);
    expect({ color, even: ratio >= 4.5 && ratio < 5 }).toEqual({ color, even: true });
    const mark = contrastRatio(chartColor(color), getPalette().background);
    expect({ color, even: mark >= 3 && mark < 3.3 }).toEqual({ color, even: true });
  }
});

it('stands out from the card in the dark as the app’s own badge does, never as a darker hole in it', () => {
  applyScheme('dark');
  const { surface, primaryTint } = getPalette();
  const own = contrastRatio(primaryTint, surface);
  for (const color of colours) {
    const { fill } = categoryTone(color)!;
    expect({ color, lifted: hexToHsl(fill)[2] > hexToHsl(surface)[2] }).toEqual({ color, lifted: true });
    expect({ color, even: Math.abs(contrastRatio(fill, surface) - own) < 0.5 }).toEqual({
      color,
      even: true,
    });
  }
});

it('leaves a colour that is not hex, or none, to the neutral tile', () => {
  expect(categoryTone('rebeccapurple')).toBeNull();
  expect(categoryTone('')).toBeNull();
  expect(categoryTone(undefined)).toBeNull();
  expect(categoryTone('#12')).toBeNull();
});

it('gives the same tone again for the same colour, and a new one when the mode changes', () => {
  applyScheme('light');
  const first = categoryTone('#FF9E7D');
  expect(categoryTone('#FF9E7D')).toBe(first);
  applyScheme('dark');
  expect(categoryTone('#FF9E7D')).not.toBe(first);
  expect(categoryTone('#FF9E7D')!.fill).not.toBe(first!.fill);
});

it('keeps chart colours legible on both tracks and preserves colours that already contrast', () => {
  applyScheme('dark');
  for (const color of [...colours, '#000', '#001133', '#00F']) {
    expect(contrastRatio(chartColor(color), getPalette().home.control)).toBeGreaterThanOrEqual(4.5);
  }
  expect(chartColor('#AFF')).toBe('#AFF');
  applyScheme('light');
  for (const color of [...colours, '#fff', '#FFFF00', '#0F0']) {
    expect(contrastRatio(chartColor(color), getPalette().background)).toBeGreaterThanOrEqual(3);
  }
  expect(chartColor('#001133')).toBe('#001133');
});
