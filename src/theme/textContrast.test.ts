import { PALETTES } from './palette';
import { HOME_INK } from '@/features/home/homeInk';
import { contrastRatio as contrast } from '@/lib/color';
import { HOME_TONES, hueWash } from '@/features/home/homeTones';
import { applyScheme, getScheme } from './scheme';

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
      [c.onInk, c.action],
      [c.ink, c.home.selected],
      [c.ink, c.home.pressed],
      [c.incomeText, c.incomeTint],
      [c.expenseText, c.expenseTint],
      [c.dueInk, c.dueRow],
      [c.onFlat, c.flatMint],
      [c.accentInk, c.accentTint],
      [c.link, c.primaryTint],
      [c.incomeText, c.secondaryTint],
      [c.dueInk, c.goldTint],
    ];
    for (const [text, fill] of pairs) expect(contrast(text, fill)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps Home’s own panel, buttons, bills and signs readable', () => {
    const tones = HOME_TONES[scheme];
    const pairs = [
      ...tones.panel.flatMap((fill) => [
        [c.textPrimary, fill],
        [c.textSecondary, fill],
        [c.link, fill],
      ]),
      ...tones.expense.map((fill) => [c.onCoral, fill]),
      ...tones.income.map((fill) => [c.incomeText, fill]),
      ...tones.transfer.map((fill) => [c.link, fill]),
      ...tones.soon.flatMap((fill) => [
        [c.textPrimary, fill],
        [c.warnInk, fill],
      ]),
      ...tones.late.flatMap((fill) => [
        [c.textPrimary, fill],
        [c.expenseText, fill],
      ]),
      [c.warnInk, tones.soonTile],
      [c.expenseText, tones.soonTile],
      ...[tones.spent, tones.saved, tones.due].map((tone) => [tone.ink, tone.fill]),
    ];
    for (const [text, fill] of pairs) {
      expect({ text, fill, ok: contrast(text, fill) >= 4.5 }).toEqual({ text, fill, ok: true });
    }
  });

  it('keeps an account’s name and balance readable on every account colour', () => {
    const before = getScheme();
    applyScheme(scheme);
    try {
      for (const hue of [c.flatBlue, c.flatLime, c.secondary, c.idGoldDeep, c.idCoralDeep]) {
        for (const fill of hueWash(hue).slope) {
          for (const text of [
            c.textPrimary,
            HOME_TONES[scheme].owed,
            scheme === 'dark' ? c.textSecondary : '#35435A',
          ]) {
            expect({ text, fill, ok: contrast(text, fill) >= 4.5 }).toEqual({ text, fill, ok: true });
          }
        }
      }
    } finally {
      applyScheme(before);
    }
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

it('separates dark segmented selections from their tracks while keeping labels readable', () => {
  const c = PALETTES.dark;
  for (const track of [c.tray, c.home.control]) {
    expect(contrast(c.pill, track)).toBeGreaterThanOrEqual(1.8);
    expect(contrast(c.textSecondary, track)).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrast(c.textPrimary, c.pill)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c.link, c.home.selected)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c.link, c.primaryTint)).toBeGreaterThanOrEqual(4.5);
});

it('keeps dark sheet actions, destructive buttons and field selections legible', () => {
  const c = PALETTES.dark;
  for (const [label, fill] of [
    [c.onCoral, c.coral],
    [c.surface, c.expenseText],
    [c.textPrimary, c.surface],
    [c.textPrimary, c.home.selected],
    [c.textMuted, c.surfaceAlt],
    [c.action, c.surfaceAlt],
  ]) {
    expect(contrast(label, fill)).toBeGreaterThanOrEqual(4.5);
  }
});
