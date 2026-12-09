import { PALETTES } from './palette';
import { SUMMARY_INK, LIGHT_GRADIENT, DARK_GRADIENT } from '@/components/SummaryGradient';
import { HOME_INK } from '@/features/home/homeInk';
import { contrastRatio as contrast } from '@/lib/color';

describe.each(['light', 'dark'] as const)('body text in %s mode', (scheme) => {
  const c = PALETTES[scheme];
  const surfaces = { page: c.background, card: c.surface, raised: c.surfaceAlt, control: c.home.control };
  const roles = { textPrimary: c.textPrimary, textSecondary: c.textSecondary, textMuted: c.textMuted };

  it.each(Object.keys(roles) as (keyof typeof roles)[])('keeps %s readable on every surface', (role) => {
    for (const [name, fill] of Object.entries(surfaces)) {
      expect({ role, name, ratio: contrast(roles[role], fill) >= 4.5 }).toEqual({ role, name, ratio: true });
    }
  });

  it('keeps selected controls and financial states readable on their fills', () => {
    const pairs = [
      [c.ink, c.home.selected],
      [c.ink, c.home.pressed],
      [c.incomeText, c.incomeTint],
      [c.expenseText, c.expenseTint],
      [c.dueInk, c.dueRow],
      [c.onFlat, c.flatMint],
    ];
    for (const [text, fill] of pairs) expect(contrast(text, fill)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the month card text and spending ticks readable across its wash', () => {
    const ink = HOME_INK[scheme];
    for (const fill of [ink.panelTop, ink.panelBottom]) {
      for (const text of [ink.text, ink.secondary, ink.positive, ink.negative, ink.link]) {
        expect(contrast(text, fill)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(ink.tick, fill)).toBeGreaterThanOrEqual(3);
      expect(contrast(ink.today, fill)).toBeGreaterThanOrEqual(3);
      expect(contrast(c.dueInk, fill)).toBeGreaterThanOrEqual(3);
    }
  });
});

// The blue summary card (Home, Reports, Debt): its text roles sit on a gradient, so each must read on all three of its
// stops, not only the middle one.
describe.each([
  ['light', SUMMARY_INK.light, LIGHT_GRADIENT],
  ['dark', SUMMARY_INK.dark, DARK_GRADIENT],
] as const)('the summary card in %s mode', (_mode, ink, stops) => {
  it.each(['text', 'secondary', 'positive', 'negative', 'link'] as const)(
    'keeps %s readable on every stop',
    (role) => {
      for (const stop of stops) {
        expect({ role, stop, ok: contrast(ink[role], stop) >= 4.5 }).toEqual({ role, stop, ok: true });
      }
    }
  );
});
