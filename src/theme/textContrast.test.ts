import { PALETTES } from './palette';
import { HOME_INK } from './ink';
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
      [c.onInk, c.action],
      [c.ink, c.home.selected],
      [c.ink, c.home.pressed],
      [c.textSecondary, c.home.selected],
      [c.incomeText, c.incomeTint],
      [c.expenseText, c.expenseTint],
      [c.onPicked, c.picked],
      [c.link, c.primaryTint],
      [c.dueInk, c.goldTint],
    ];
    for (const [text, fill] of pairs) expect(contrast(text, fill)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the month card text readable across its wash', () => {
    const ink = HOME_INK[scheme];
    for (const fill of [ink.panelTop, ink.panelBottom]) {
      for (const text of [ink.text, ink.secondary, ink.positive, ink.negative, ink.link]) {
        expect(contrast(text, fill)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(ink.today, fill)).toBeGreaterThanOrEqual(3);
      expect(contrast(c.dueInk, fill)).toBeGreaterThanOrEqual(3);
    }
  });

  it("tells the money ring's shares and marks apart from what they stand on", () => {
    const ink = HOME_INK[scheme];
    // Each share stands out from the track under it.
    for (const share of [ink.shareSpent, ink.shareSaved, ink.shareDue]) {
      expect(contrast(share, ink.ringTrack)).toBeGreaterThanOrEqual(1.3);
    }
    // The line of the days gone shows on its own track, and the picked day's dot wears a white rim on it.
    expect(contrast(ink.line, ink.lineTrack)).toBeGreaterThanOrEqual(2);
    expect(contrast(c.onPicked, ink.rim)).toBeGreaterThanOrEqual(3);
  });
});

it('separates dark segmented selections from their tracks while keeping labels readable', () => {
  const c = PALETTES.dark;
  // On the page the track is a white tile's colour; on a tile it is the page's.
  for (const track of [c.surface, c.background, c.home.control]) {
    expect(contrast(c.picked, track)).toBeGreaterThanOrEqual(1.8);
    expect(contrast(c.textSecondary, track)).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrast(c.onPicked, c.picked)).toBeGreaterThanOrEqual(4.5);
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
