import * as XLSX from 'xlsx-js-style';
import { getCurrencySymbol } from './money';

/**
 * The workbook's own paper palette as plain 6-digit RGB hex (xlsx-js-style takes "RRGGBB", no alpha): the warm cream the
 * PDF report uses too, not the colours of a screen.
 */
export const C = {
  ink: '12130F',
  surface: 'FFFDF6',
  surfaceAlt: 'F3ECE0',
  sky: '8FCBFF',
  gold: 'F0E1A8',
  income: '1C9A5B',
  incomeTint: 'DDF2E5',
  expense: 'E23F55',
  expenseTint: 'FBE1E4',
  white: 'FFFFFF',
  textMuted: '948E7C',
  borderSoft: 'E6DFC9', // the hairline of the grid
};

/**
 * A stored category colour ('#RGB' or '#RRGGBB') as the six digits a workbook needs. Anything else (a hand-edited
 * backup can hold any text) becomes the muted grey: a bad value there makes Excel call the whole file damaged.
 */
export function excelRgb(color: string): string {
  const hex = color.replace('#', '');
  if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return C.textMuted;
  return hex.length === 3 ? hex.replace(/./g, (c) => c + c) : hex;
}

export const FONT_NAME = 'Calibri'; // Archivo (the app’s own display font) isn’t available to Excel — bold + color carries the identity instead.

// No freeze panes: xlsx-js-style has no `!freeze`/sheetView API, and the alternatives (paid SheetJS Pro or
// hand-patching the sheet XML) are too fragile for a nice-to-have.

/** A thin border on all four sides — every bordered cell in this file uses this, so the grid reads as one table instead of colour patches with no edges. */
export function allBorders(color: string, style: XLSX.BorderType = 'thin') {
  const side = { style, color: { rgb: color } };
  return { top: side, bottom: side, left: side, right: side };
}

export type CellStyle = XLSX.CellStyle;

export const titleStyle: CellStyle = {
  font: { name: FONT_NAME, bold: true, sz: 18, color: { rgb: C.sky } },
  fill: { fgColor: { rgb: C.ink }, patternType: 'solid' },
  alignment: { vertical: 'center', horizontal: 'left' },
};

export const subtitleStyle: CellStyle = {
  font: { name: FONT_NAME, italic: true, sz: 10, color: { rgb: C.surfaceAlt } },
  fill: { fgColor: { rgb: C.ink }, patternType: 'solid' },
  alignment: { vertical: 'center', horizontal: 'left' },
};

export function headerStyle(): CellStyle {
  return {
    font: { name: FONT_NAME, bold: true, sz: 11, color: { rgb: C.white } },
    fill: { fgColor: { rgb: C.ink }, patternType: 'solid' },
    alignment: { vertical: 'center', horizontal: 'left' },
    // A full border, not just the bottom edge, so the header reads as the first row of the same table
    // rather than a lid on a borderless body.
    border: allBorders(C.ink),
  };
}

export function bodyStyle(shaded: boolean, extra?: CellStyle): CellStyle {
  return {
    font: { name: FONT_NAME, sz: 10.5, ...(extra?.font ?? {}) },
    fill: { fgColor: { rgb: shaded ? C.surfaceAlt : C.surface }, patternType: 'solid' },
    alignment: { vertical: 'center', horizontal: extra?.alignment?.horizontal ?? 'left' },
    // Every body cell gets a hairline border: a coloured fill with no border floats over Excel's default
    // gridlines instead of forming a table.
    border: allBorders(C.borderSoft),
    numFmt: extra?.numFmt,
  };
}

export function totalRowStyle(extra?: CellStyle): CellStyle {
  return {
    font: { name: FONT_NAME, bold: true, sz: 10.5, color: { rgb: C.ink } },
    fill: { fgColor: { rgb: C.gold }, patternType: 'solid' },
    border: allBorders(C.ink),
    alignment: { vertical: 'center', horizontal: extra?.alignment?.horizontal ?? 'left' },
    numFmt: extra?.numFmt,
  };
}

/** One Summary KPI tile's fill+border, applied to every physical cell in its merge so the block reads as one solid card, not just its top-left cell. */
function tileStyle(fill: string): CellStyle {
  return {
    fill: { fgColor: { rgb: fill }, patternType: 'solid' },
    border: allBorders(C.ink),
    alignment: { vertical: 'center', horizontal: 'left' },
  };
}

export function tileLabelStyle(fill: string): CellStyle {
  return {
    ...tileStyle(fill),
    font: { name: FONT_NAME, sz: 9, color: { rgb: C.textMuted } },
  };
}

export function tileValueStyle(fill: string, numFmt: string, color: string): CellStyle {
  return {
    ...tileStyle(fill),
    font: { name: FONT_NAME, bold: true, sz: 13, color: { rgb: color } },
    numFmt,
  };
}

export function moneyFmt(currency: string): string {
  const symbol = getCurrencySymbol(currency);
  // The yen has no minor unit: whole, as formatMoney prints it.
  const digits = currency === 'JPY' ? '#,##0' : '#,##0.00';
  // Escaped so Excel treats the symbol as a literal, not a format directive; negatives render red with a
  // leading minus, matching how the app colours expenses.
  return `"${symbol}"${digits};[Red]-"${symbol}"${digits}`;
}

/** Writes one styled cell of text or a number. */
export function setCell(ws: XLSX.WorkSheet, ref: string, value: string | number, style: CellStyle) {
  ws[ref] = { t: typeof value === 'number' ? 'n' : 's', v: value, s: style };
}

export function setFormula(
  ws: XLSX.WorkSheet,
  ref: string,
  formula: string,
  cached: number,
  style: CellStyle
) {
  ws[ref] = { t: 'n', f: formula, v: cached, s: style };
}

export function extendRef(ws: XLSX.WorkSheet, ref: string) {
  const range = XLSX.utils.decode_range(ws['!ref'] ?? ref);
  const cell = XLSX.utils.decode_cell(ref);
  range.s.r = Math.min(range.s.r, cell.r);
  range.s.c = Math.min(range.s.c, cell.c);
  range.e.r = Math.max(range.e.r, cell.r);
  range.e.c = Math.max(range.e.c, cell.c);
  ws['!ref'] = XLSX.utils.encode_range(range);
}
