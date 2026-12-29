/**
 * The family sheet as HTML for Android's PDF maker. As in the money report, Android ignores CSS page margins, so
 * every page is a fixed A4 box built here, from blocks of known height, and a line is never split across pages.
 */
import * as Print from 'expo-print';
import { File } from 'expo-file-system';
import { dayMonthYear } from './dateLabels';
import { familyDetail, type FamilySection } from './familySheet';
import { formatMoney } from './money';
import { REPORT_ASSETS } from './report/embeddedAssets';
import { esc } from './report/pdfHtml';

const A4 = { width: 595, height: 842 };

// Millimetres.
const PAGE_HEIGHT = 297;
const TOP = 16;
const BOTTOM = 18;
export const FAMILY_PAGE_ROOM = PAGE_HEIGHT - TOP - BOTTOM;
const TITLE = 22;
const HEADING = 11;
const LINE = 12;
const NOTE_LINE = 6;
/** A note line this long still fits the page width, even in wide letters. */
const NOTE_WRAP = 70;

interface Block {
  h: number;
  html: string;
}

export interface FamilySheetContent {
  sections: FamilySection[];
  amounts: boolean;
  note: string;
}

/** The note as lines of a known height: the typed line breaks, then words wrapped, and a very long word cut. */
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

/** Fills pages in order. A heading moves on with its first line, and a section carried over says its name again. */
function paginate(groups: { heading?: string; rows: Block[] }[], first: Block): string[][] {
  const pages: string[][] = [[first.html]];
  let used = first.h;
  const add = (block: Block) => {
    pages[pages.length - 1].push(block.html);
    used += block.h;
  };
  const turn = () => {
    pages.push([]);
    used = 0;
  };
  const heading = (text: string): Block => ({ h: HEADING, html: `<h2>${esc(text)}</h2>` });
  for (const group of groups) {
    const head = group.heading ? HEADING : 0;
    if (used + head + (group.rows[0]?.h ?? 0) > FAMILY_PAGE_ROOM) turn();
    if (group.heading) add(heading(group.heading));
    for (const row of group.rows) {
      if (used + row.h > FAMILY_PAGE_ROOM) {
        turn();
        if (group.heading) add(heading(`${group.heading} (continued)`));
      }
      add(row);
    }
  }
  return pages;
}

export function buildFamilySheetHtml(
  content: FamilySheetContent,
  today: string,
  assets: { archivo: string; archivoBold: string } = REPORT_ASSETS
): { html: string; pageCount: number } {
  const { amounts } = content;
  const groups: { heading?: string; rows: Block[] }[] = content.sections.map((section) => ({
    heading: section.title,
    rows: section.lines.map((line) => ({
      h: LINE,
      html: `<div class="line"><div><b>${esc(line.name)}</b><small>${esc(familyDetail(line, amounts))}</small></div>${
        amounts ? `<strong>${esc(formatMoney(line.amountMinor, line.currency))}</strong>` : ''
      }</div>`,
    })),
  }));
  if (content.note.trim())
    groups.push({
      heading: 'Papers and anything else',
      rows: wrapNote(content.note).map((text) => ({
        h: NOTE_LINE,
        html: `<p>${esc(text) || '&nbsp;'}</p>`,
      })),
    });
  const title: Block = {
    h: TITLE,
    html: `<header><h1>For my family</h1><span>Made in Yume on ${esc(dayMonthYear(today))}</span></header>`,
  };
  const pages = paginate(groups, title);
  const css = `
@font-face{font-family:YA;src:url(data:font/ttf;base64,${assets.archivo}) format('truetype');font-weight:400}
@font-face{font-family:YA;src:url(data:font/ttf;base64,${assets.archivoBold}) format('truetype');font-weight:600}
*{box-sizing:border-box;margin:0;padding:0}
@page{size:A4;margin:0}
html,body{width:210mm}
body{font-family:YA,'Noto Sans',Roboto,sans-serif;color:#182236;font-size:10pt}
b,strong{font-weight:600}
.page{position:relative;width:210mm;height:${PAGE_HEIGHT - 0.4}mm;padding:${TOP}mm 16mm 0;overflow:hidden;page-break-after:always;break-after:page}
.page:last-child{page-break-after:auto;break-after:auto}
header{height:${TITLE}mm}
h1{font-size:22pt;font-weight:600;line-height:1.2}
header span{color:#565F73;font-size:9pt}
h2{height:${HEADING}mm;padding-top:4mm;border-top:0.3mm solid #D7DAE0;font-size:9pt;font-weight:600;color:#245797}
.line{height:${LINE}mm;display:flex;justify-content:space-between;align-items:center;gap:6mm}
.line div{min-width:0}
.line b,.line small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.35}
.line small{color:#565F73;font-size:8pt}
.line strong{white-space:nowrap}
p{height:${NOTE_LINE}mm;white-space:nowrap;overflow:hidden}
footer{position:absolute;left:16mm;right:16mm;bottom:8mm;display:flex;justify-content:space-between;color:#565F73;font-size:8pt}`;
  const body = pages
    .map(
      (blocks, i) =>
        `<section class="page">${blocks.join('')}<footer><span>Made on this phone. Keep it somewhere safe.</span><span>Page ${i + 1} of ${pages.length}</span></footer></section>`
    )
    .join('');
  return {
    html: `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${css}</style></head><body>${body}</body></html>`,
    pageCount: pages.length,
  };
}

export async function generateFamilySheetPdf(
  content: FamilySheetContent,
  today: string
): Promise<Uint8Array> {
  const { html } = buildFamilySheetHtml(content, today);
  const printed = await Print.printToFileAsync({ html, ...A4 });
  const file = new File(printed.uri);
  try {
    return await file.bytes();
  } finally {
    try {
      if (file.exists) file.delete();
    } catch {
      // The sheet itself was made; a leftover cache file is cleared by Android.
    }
  }
}
