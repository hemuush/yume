/**
 * Yume's colours as a table per mode. `theme.colors.x` (see `constants/theme.ts`) is the entry of the mode the app is
 * in right now, so a screen keeps reading `theme.colors.ink` and gets the right value in light or dark.
 */
import { getScheme, type Scheme } from './scheme';
import { BRAND } from './brand';

const brand: Record<keyof typeof BRAND, string> = BRAND;

const LIGHT = {
  background: '#F0F8FF',
  surface: '#FFFFFF',
  surfaceAlt: '#E5E9F0',
  home: {
    background: '#F0F8FF',
    surface: '#FFFFFF',
    control: '#E2E5EF',
    selected: '#D9E7FC',
    pressed: '#CCDDF3',
    edge: '#D8DBE6',
    secondaryText: '#475268',
  },

  ink: '#182236',
  // The cursor, the edge of the field being typed in and a spinner: a blue that reads on paper, the logo's sky on the dark.
  action: '#245797',
  // What is picked, everywhere: a tab, a chip, a day, a tick. The logo's sky in both modes, with dark ink on it.
  picked: brand.primary,
  onPicked: '#182236',
  // The colour of text or an icon on an ink fill (a picked chip, the dark toast): the paper itself.
  onInk: '#F7F6F2',
  inkSoft: '#475268',

  // Sky-blue is the signature accent: the lead role.
  primary: brand.primary,
  // The empty part of a progress bar.
  track: '#DCE7F7',
  // The edge of a control that is off: a switch, an empty tick box.
  controlOff: '#7E90AC',
  // What a drawing measures with: the month ring's beads, bars and progress lines. The logo's sky, deep enough on paper
  // for a thin line to read.
  data: '#4A85DA',
  primaryTint: '#E6F0FF',
  secondary: brand.secondary,
  secondaryTint: '#DFF5ED',
  // A deeper mint for a thin edge on a small mint dot (Home's Saved tile).
  secondaryDeep: '#2FB98A',
  accent: '#C9B8FF', // lavender
  accentTint: '#F1ECFF',
  accentInk: '#65439D',
  gold: '#F0E1A8',
  goldTint: '#FBF3E0',

  // The logo's dot: the Add button and the "free to spend" arc, the only warm accent.
  coral: brand.dot,
  onCoral: '#182236',
  // The mark of today and of what is chosen: thin lines only (a tick, the rule under a tab). The logo's dot,
  // deepened on paper so a 2 dp line still reads.
  today: '#C14B39',
  // The one soft light behind a screen's main figure.
  glow: '#9EC5FC',

  income: '#15664A',
  incomeTint: '#E1F2E9',
  expense: '#A72D2F',
  expenseTint: '#FBE9E5',
  // Deeper income/expense shades for text and numbers under ~18px; the livelier pair above is for icons,
  // bars and dots only (under 4.5:1 on the cream surfaces).
  incomeText: '#15664A',
  expenseText: '#A72D2F',
  // Amber for warning text and small icons: idGoldDeep is ~2:1 on the cream
  // surfaces, so it stays for fills (bars, tints) only.
  warnInk: '#805100',

  textPrimary: '#182236',
  textSecondary: '#475268',
  textMuted: '#565F73', // 4.5:1+ on card, page and surfaceAlt

  flatLime: '#E0F0A8',
  onFlat: '#12130F',

  // Identity-card tones: teal/sage (income, surplus) and coral/gold (spend, debt) are related families, pale
  // fills; coral and gold also have a deeper tone for icon circles or figures. Never mix families on a card.
  idTeal: '#DAF5F0',
  idSage: '#E9F3DA',
  idCoral: '#FFE3D6',
  idCoralDeep: '#FC7B5E',
  idGold: '#FBF0CE',
  idGoldDeep: '#E0AC3F',

  // A soft warm hairline for the calm card style, separating cards by a thin line and whitespace.
  // This is the default edge for cards, chips, inputs and sheets; `border` (ink) is the rare exception.
  borderSoft: '#D7DAE0',
  // A fainter line for dividers inside a card (Home's legend, the glance card's rows).
  divider: '#D7DAE0',

  // One disc colour per Plan collection (Plan at a glance); the glyph on it is `onFlat`, dark in both modes.
  collection: { budgets: '#9EC5FC', goals: '#8FE8C8', investments: '#C9B8FF', debt: '#FC7B5E' },
  // Home's month slices, one colour per meaning everywhere they appear (ring, legend dots, meters).
  // Equal-lightness pastels so no slice shouts over another; they are fills only, never text.
  slice: {
    spent: '#737A8B', // warm grey: money already gone is quiet
    saved: '#3D9278',
    due: '#B57D32',
    free: '#FC7B5E', // free to spend: the coral dot of the logo
    debt: '#BBA9F7',
  },
  // The "still to pay" family: a pale row behind a bill due soon, and its text.
  dueRow: '#F5EEDF',
  dueInk: '#79500C',
  // The soft tray under the month card's figures (Today, pace).
  tray: '#E9EBEF',
  // The chosen pill of a segmented switch, and the track of a meter.
  pill: '#FFFFFF',
  trayTrack: '#D6DCE5',
  // One bar split between a few accounts, biggest first: one blue stepping down, then the quiet rest.
  shares: { first: '#245797', second: '#4A85DA', third: '#9EC5FC', rest: '#C6D3E6' },
  // The one grey segment that joins the thin categories in the Reports breakdown bar.
  otherSlice: '#818DA4',
  // Readable sky for links and the transfer icon: 5.6:1 on the card, 5:1 on the page.
  link: '#245797',

  // Ink at a little more opacity — a hairline on a translucent chip.
  inkHairline: 'rgba(24,34,54,0.1)',
  // A clearer ink line for rails and rings that must read on cream (a timeline rail, a dot's ring), ~1.9:1.
  inkLine: 'rgba(24,34,54,0.16)',
  // Ink for an "off" state or a faint chart line that still has to be seen (~1.9:1 on the card).
  inkOff: 'rgba(24,34,54,0.28)',
  // What sets the floating tab bar off from the page it is over: its edge and its shade.
  floatEdge: '#FFFFFF',
  floatShade: '0px 6px 20px rgba(36,87,151,0.14)',
  // The dimmed backdrop behind every sheet and dialog: warm ink, light
  // enough that you still see where you were (calm sheets).
  scrim: 'rgba(24,34,54,0.3)',
};

/** Every colour token a screen can read. Each mode's table must give every one a value. */
export type Palette = typeof LIGHT;

/**
 * The dark mode: graphite canvas in layers (page, card, tray, control), each a step lighter than the one below, with the logo's sky for what is selected. Text and the lead colours are
 * lifted (the sky and the coral stay the logo's; green, red and amber are the lighter shades that read on dark),
 * tints become deep washes, and edges separate adjacent layers. Pastel fills used for category and account
 * marks stay pastel, with dark ink on them.
 */
const DARK: Palette = {
  background: '#0D0F14',
  surface: '#191C23',
  surfaceAlt: '#22262F',
  home: {
    background: '#0D0F14',
    surface: '#191C23',
    control: '#272C36',
    selected: '#344B70',
    pressed: '#3C5478',
    edge: '#3B4251',
    secondaryText: '#C3C9D5',
  },

  ink: '#F1F3F8',
  action: '#9EC5FC',
  picked: brand.primary,
  onPicked: '#162335',
  onInk: '#162335',
  inkSoft: '#BCC3D0',

  primary: brand.primary,
  track: '#2C3442',
  controlOff: '#7C8799',
  data: '#9EC5FC',
  primaryTint: '#20334E',
  secondary: brand.secondary,
  secondaryTint: '#193732',
  secondaryDeep: '#4FD0A0',
  accent: '#C9B8FF',
  accentTint: '#302944',
  accentInk: '#D1BEFF',
  gold: '#F0E1A8',
  goldTint: '#382F20',

  coral: brand.dot,
  onCoral: '#0C1230',
  today: '#FC7B5E',
  glow: '#344B70',

  income: '#81D8B4',
  incomeTint: '#18372F',
  expense: '#FFA29C',
  expenseTint: '#40262D',
  incomeText: '#81D8B4',
  expenseText: '#FFA29C',
  warnInk: '#F0C575',

  textPrimary: '#F1F3F8',
  textSecondary: '#BCC3D0',
  textMuted: '#A1ABBD',

  flatLime: '#E0F0A8',
  onFlat: '#12130F',

  idTeal: '#1B2B28',
  idSage: '#222A1B',
  idCoral: '#33241F',
  idCoralDeep: '#FC7B5E',
  idGold: '#2E2A1A',
  idGoldDeep: '#E0AC3F',

  borderSoft: '#323844',
  divider: '#323844',

  // One disc colour per Plan collection (Plan at a glance); the glyph on it is `onFlat`, dark in both modes.
  collection: { budgets: '#9EC5FC', goals: '#8FE8C8', investments: '#C9B8FF', debt: '#FC7B5E' },
  slice: {
    spent: '#8C96AD',
    saved: '#79C9AF',
    due: '#E1AF65',
    free: '#FC7B5E',
    debt: '#BBA9F7',
  },
  dueRow: '#302820',
  dueInk: '#F0C575',
  tray: '#20242D',
  pill: '#40577B',
  trayTrack: '#424A5A',
  shares: { first: '#9EC5FC', second: '#5B8FDB', third: '#3A5F96', rest: '#59647A' },
  otherSlice: '#9AA7BA',
  link: '#9EC5FC',

  inkHairline: 'rgba(255,255,255,0.12)',
  inkLine: 'rgba(255,255,255,0.18)',
  inkOff: 'rgba(255,255,255,0.3)',
  floatEdge: '#323844',
  floatShade: '0px 0px 0px transparent',
  scrim: 'rgba(0,0,0,0.55)',
};

export const PALETTES: Record<Scheme, Palette> = {
  light: LIGHT,
  dark: DARK,
};

export function getPalette(): Palette {
  return PALETTES[getScheme()];
}
