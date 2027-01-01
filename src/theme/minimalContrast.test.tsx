/**
 * The pairs the flat look brought in, in both modes: words over the soft light, marks on the bare page, what sits on
 * an ink fill or the coral button, and a sheet against the dimmed screen behind it. Text needs 4.5:1, a mark 3:1.
 */
import { StyleSheet } from 'react-native';
import { act, create } from 'react-test-renderer';
import { AccentDot } from '@/components/AccentDot';
import { SOFT_LIGHT_PEAK } from '@/components/SoftLight';
import { TextInput } from '@/components/Text';
import { CATEGORY_COLOR_PALETTE, theme } from '@/constants/theme';
import { categoryTone, chartColor } from '@/lib/categoryTone';
import { contrastRatio as contrast } from '@/lib/color';
import { PALETTES } from './palette';
import { applyScheme } from './scheme';

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** `over` at `alpha` on `ground`, as one opaque colour. */
const blend = (over: string, ground: string, alpha: number) => {
  const below = channels(ground);
  return `#${channels(over)
    .map((v, i) =>
      Math.round(v * alpha + below[i] * (1 - alpha))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
};

afterEach(() => applyScheme('light'));

describe.each(['light', 'dark'] as const)('the flat look in %s', (mode) => {
  const c = PALETTES[mode];
  const page = c.background;
  const lit = blend(c.glow, page, SOFT_LIGHT_PEAK);
  beforeEach(() => {
    applyScheme(mode);
  });

  it('keeps every word readable at the brightest point of the soft light', () => {
    for (const text of [
      c.textPrimary,
      c.textSecondary,
      c.textMuted,
      c.incomeText,
      c.expenseText,
      c.warnInk,
      c.dueInk,
      c.link,
    ])
      expect(contrast(text, lit)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the coral mark and the solid part of a progress line at 3:1 on the page and in the light', () => {
    for (const ground of [page, lit, c.surface])
      for (const mark of [c.today, c.ink, c.warnInk, c.expense, c.incomeText])
        expect(contrast(mark, ground)).toBeGreaterThanOrEqual(3);
  });

  it('keeps every category icon at 3:1 on its own badge, in a chip and on the bare page', () => {
    for (const colour of [...CATEGORY_COLOR_PALETTE, c.gold, c.idGold, '#6366F1']) {
      const { glyph, fill } = categoryTone(colour)!;
      for (const ground of [fill, c.surface, page, lit])
        expect(contrast(glyph, ground)).toBeGreaterThanOrEqual(3);
      expect(contrast(chartColor(colour), page)).toBeGreaterThanOrEqual(3);
    }
  });

  it('tells a bar, and the part of it that is filled, from what is around them', () => {
    for (const ground of [page, c.surface]) expect(contrast(c.data, ground)).toBeGreaterThanOrEqual(3);
    // The pale part only shows how long the bar could be; its filled part is what is read.
    expect(contrast(c.data, c.track)).toBeGreaterThanOrEqual(2.4);
  });

  it('reads on an ink fill, the coral button, the coral switch and the red one', () => {
    expect(contrast(page, c.ink)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.onCoral, c.coral)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(page, c.today)).toBeGreaterThanOrEqual(3);
    expect(contrast(c.onInk, c.expenseText)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps fine rules visible but quiet', () => {
    for (const rule of [c.divider, c.borderSoft]) {
      expect(contrast(rule, page)).toBeGreaterThanOrEqual(1.15);
      expect(contrast(rule, page)).toBeLessThan(2);
    }
  });

  it('tells a sheet from the dimmed screen behind it, by its ground or by its edge', () => {
    const [, r, g, b, alpha] = /rgba\((\d+),(\d+),(\d+),([\d.]+)\)/.exec(c.scrim)!;
    const over = `#${[r, g, b].map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`;
    const dimmed = blend(over, page, Number(alpha));
    expect(Math.max(contrast(page, dimmed), contrast(c.borderSoft, dimmed))).toBeGreaterThanOrEqual(1.5);
  });

  it('draws the dot of a picked day in a colour that reads on its sky disc', () => {
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<AccentDot onPicked />);
    });
    const { backgroundColor } = StyleSheet.flatten(tree.root.findByType('View' as never).props.style);
    expect(contrast(backgroundColor, c.picked)).toBeGreaterThanOrEqual(3);
    act(() => tree.unmount());
  });

  it('gives a field its own hint and caret colours, whatever mode the phone is in', () => {
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<TextInput placeholder="e.g. 800" />);
    });
    const input = tree.root.findAll(
      (n) => typeof n.type === 'string' && n.props.placeholder === 'e.g. 800'
    )[0];
    expect(input.props).toMatchObject({
      keyboardAppearance: mode,
      placeholderTextColor: theme.colors.textMuted,
      cursorColor: theme.colors.action,
    });
    act(() => tree.unmount());
  });
});
