/**
 * The family sheet as pictures. This only lays them out: a list of boxes, lines and words with fixed positions,
 * which FamilyPicture draws as SVG and saves as a PNG. A picture is 360 wide and saved three times that size
 * (1080 px), and never taller than a phone screen (about 9:19.5): a longer sheet goes over several pictures.
 */
import { dayMonthYear } from './dateLabels';
import { familyDetail, type FamilyLine, type FamilySection } from './familySheet';
import { formatMaskableMoney } from './money';
import { theme } from '@/constants/theme';
import { PALETTES } from '@/theme/palette';

export const PICTURE_WIDTH = 360;
export const PICTURE_MAX_HEIGHT = 780;
export const PICTURE_SCALE = 3;

// Always the light colours: the picture is read in someone else's chat, not in this app.
const ink = PALETTES.light;
const font = theme.font;

export interface PictureRect {
  type: 'rect';
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  fill: string;
  stroke?: string;
}
export interface PictureText {
  type: 'text';
  x: number;
  /** The baseline. */
  y: number;
  text: string;
  size: number;
  font: string;
  weight: '400' | '600' | '700';
  fill: string;
  anchor?: 'middle' | 'end';
}
export type PictureItem = PictureRect | PictureText;

export interface Picture {
  height: number;
  items: PictureItem[];
}

export interface FamilyPictureContent {
  sections: FamilySection[];
  amounts: boolean;
  note: string;
  /** Hide amounts is on: savings and investments show as dots here too. */
  hidePrivate: boolean;
}

const MARGIN = 14;
const PAD = 14;
const GAP = 10;
const CARD_WIDTH = PICTURE_WIDTH - 2 * MARGIN;
const INNER = CARD_WIDTH - 2 * PAD;
const LEFT = MARGIN + PAD;
const RIGHT = PICTURE_WIDTH - MARGIN - PAD;
const CARD_HEAD = 34;
const CARD_FOOT = 6;
const ROW = 42;
const NOTE_ROW = 19;
const FIRST_HEAD = 84;
const NEXT_HEAD = 46;
const TILES = 58;
const FOOTER = 34;
/** A note line this long still fits the card, even in wide letters. */
const NOTE_WRAP = 40;

const TILE_FILL: Record<FamilySection['key'], string> = {
  have: ink.incomeTint,
  owe: ink.idCoral,
  owed: ink.primaryTint,
};
const TILE_LABEL: Record<FamilySection['key'], string> = {
  have: 'We have',
  owe: 'We owe',
  owed: 'Owed to us',
};

/** The note as lines: the typed line breaks, then words wrapped, and a very long word cut. */
export function wrapNote(note: string, width = NOTE_WRAP): string[] {
  const lines: string[] = [];
  for (const typed of note.trim().split(/\r?\n/)) {
    let line: string[] = [];
    for (const word of typed.split(/\s+/).filter(Boolean)) {
      // By character, so an emoji is never cut in half.
      let letters = Array.from(word);
      if (line.length && line.length + 1 + letters.length > width) {
        lines.push(line.join(''));
        line = [];
      }
      while (letters.length > width) {
        lines.push(letters.slice(0, width).join(''));
        letters = letters.slice(width);
      }
      if (line.length) line.push(' ');
      line.push(...letters);
    }
    lines.push(line.join(''));
  }
  return lines;
}

/** The size at which `text` fits in `room`: `size`, or smaller down to 9. */
function sizeFor(text: string, size: number, room: number): number {
  const fits = room / (Array.from(text).length * 0.58);
  return Math.max(9, Math.min(size, Math.floor(fits * 2) / 2));
}

/** Cut to what fits in `room`, from the average width of a letter at this size. */
function fit(text: string, size: number, room: number): string {
  const letters = Array.from(text);
  const most = Math.floor(room / (size * 0.58));
  return letters.length <= most
    ? text
    : `${letters
        .slice(0, most - 1)
        .join('')
        .trimEnd()}…`;
}

function words(
  x: number,
  y: number,
  text: string,
  size: number,
  weight: 'body' | 'medium' | 'bold' | 'round',
  fill: string,
  anchor?: 'middle' | 'end'
): PictureText {
  const face = {
    body: [font.body, '400'],
    medium: [font.bodyMedium, '600'],
    bold: [font.bodyBold, '700'],
    round: [font.roundedBold, '600'],
  } as const;
  return {
    type: 'text',
    x,
    y,
    text,
    size,
    font: face[weight][0],
    weight: face[weight][1],
    fill,
    anchor,
  };
}

function money(line: FamilyLine, hidePrivate: boolean) {
  return formatMaskableMoney(line.amountMinor, {
    currency: line.currency,
    masked: hidePrivate && line.isPrivate,
  });
}

/** A section's total, or nothing when its lines are in different currencies and can't be added. */
function total(section: FamilySection, hidePrivate: boolean): string | null {
  const { currency } = section.lines[0];
  if (section.lines.some((line) => line.currency !== currency)) return null;
  return formatMaskableMoney(
    section.lines.reduce((sum, line) => sum + line.amountMinor, 0),
    { currency, masked: hidePrivate && section.lines.some((line) => line.isPrivate) }
  );
}

interface Card {
  title: string;
  rows: number;
  rowHeight: number;
  /** Draws row `i` with its top at `y`. */
  row: (i: number, y: number) => PictureItem[];
}

export function layoutFamilyPictures(content: FamilyPictureContent, today: string): Picture[] {
  const { sections, amounts, hidePrivate } = content;
  const cards: Card[] = sections.map((section) => ({
    title: section.title,
    rows: section.lines.length,
    rowHeight: ROW,
    row: (i, y) => {
      const line = section.lines[i];
      const sum = amounts ? money(line, hidePrivate) : '';
      const nameRoom = INNER - (sum ? Array.from(sum).length * 9 + 10 : 0);
      const items: PictureItem[] = [];
      if (i > 0) items.push({ type: 'rect', x: LEFT, y, w: INNER, h: 0.7, r: 0, fill: ink.divider });
      items.push(words(LEFT, y + 19, fit(line.name, 15, nameRoom), 15, 'medium', ink.textPrimary));
      const detail = familyDetail(line, amounts && !(hidePrivate && line.isPrivate));
      const size = sizeFor(detail, 12, INNER);
      items.push(words(LEFT, y + 36, fit(detail, size, INNER), size, 'body', ink.textMuted));
      if (sum) items.push(words(RIGHT, y + 19, sum, 15, 'bold', ink.textPrimary, 'end'));
      return items;
    },
  }));
  if (content.note.trim()) {
    const lines = wrapNote(content.note);
    cards.push({
      title: 'Papers and anything else',
      rows: lines.length,
      rowHeight: NOTE_ROW,
      row: (i, y) => [words(LEFT, y + 14, lines[i], 13, 'body', ink.textPrimary)],
    });
  }

  const pages: PictureItem[][] = [];
  const heights: number[] = [];
  let items: PictureItem[] = [];
  let y = 0;
  const open = () => {
    items = [];
    pages.push(items);
    if (pages.length === 1) {
      items.push(
        { type: 'rect', x: MARGIN + 2, y: 18, w: 8, h: 8, r: 4, fill: ink.coral },
        words(MARGIN + 15, 26, 'yume', 13, 'round', ink.textSecondary),
        words(PICTURE_WIDTH - MARGIN - 2, 26, dayMonthYear(today), 12, 'body', ink.textMuted, 'end'),
        words(MARGIN + 2, 62, 'For my family', 28, 'round', ink.textPrimary)
      );
      y = FIRST_HEAD - 10;
      const tiles = amounts
        ? sections
            .map((section) => ({ key: section.key, sum: total(section, hidePrivate) }))
            .filter((tile): tile is { key: FamilySection['key']; sum: string } => tile.sum !== null)
        : [];
      if (tiles.length) {
        const w = (CARD_WIDTH - 8 * (tiles.length - 1)) / tiles.length;
        tiles.forEach((tile, i) => {
          const x = MARGIN + i * (w + 8);
          items.push(
            { type: 'rect', x, y, w, h: TILES - GAP, r: 14, fill: TILE_FILL[tile.key] },
            words(x + 10, y + 19, TILE_LABEL[tile.key], 11, 'body', ink.textSecondary),
            words(x + 10, y + 38, tile.sum, sizeFor(tile.sum, 15, w - 16), 'bold', ink.textPrimary)
          );
        });
        y += TILES;
      }
    } else {
      items.push(words(MARGIN + 2, 30, 'For my family', 17, 'round', ink.textPrimary));
      y = NEXT_HEAD - 4;
    }
  };
  const close = () => heights.push(y + FOOTER);
  const room = () => PICTURE_MAX_HEIGHT - FOOTER - y;

  open();
  for (const card of cards) {
    let next = 0;
    while (next < card.rows) {
      let count = Math.floor((room() - CARD_HEAD - CARD_FOOT) / card.rowHeight);
      if (count < 1) {
        close();
        open();
        continue;
      }
      count = Math.min(count, card.rows - next);
      const h = CARD_HEAD + count * card.rowHeight + CARD_FOOT;
      items.push(
        { type: 'rect', x: MARGIN, y, w: CARD_WIDTH, h, r: 18, fill: ink.surface, stroke: ink.home.edge },
        words(LEFT, y + 23, next ? `${card.title} (continued)` : card.title, 12, 'bold', ink.link)
      );
      for (let i = 0; i < count; i++) items.push(...card.row(next + i, y + CARD_HEAD + i * card.rowHeight));
      next += count;
      y += h + GAP;
    }
  }
  close();

  return pages.map((page, i) => {
    const height = heights[i];
    const foot = words(
      PICTURE_WIDTH / 2,
      height - 14,
      `Made on my phone. No account numbers.${pages.length > 1 ? ` ${i + 1} of ${pages.length}` : ''}`,
      11,
      'body',
      ink.textMuted,
      'middle'
    );
    const paper: PictureRect = {
      type: 'rect',
      x: 0,
      y: 0,
      w: PICTURE_WIDTH,
      h: height,
      r: 0,
      fill: ink.background,
    };
    return { height, items: [paper, ...page, foot] };
  });
}
