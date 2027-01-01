import { formatPctChange, sharePct } from '@/lib/format';
import { formatMaskableMoney, formatMoney, formatMoneyDisplay, formatMoneyExact } from '@/lib/money';
import { plural } from '@/lib/plural';
import { roundedMinor } from '@/lib/round';
import type { Report, ReportEntry } from './reportData';
import { MONTH_SHORT, periodLabel } from './period';

/**
 * The money report as HTML for Android's PDF maker (expo-print). Android ignores CSS page margins and cannot
 * number pages, so every page is built here: a fixed A4 box with its own padding, blocks of known height, and
 * a paginator that never splits a row. Text is one line with an ellipsis, so heights are exact, and "Page n of
 * N" is real. Everything is absolute units (mm/pt) so the page scales the same however the WebView sizes CSS px.
 *
 * The first page is the summary (what was kept, money in and spent, where it went); the tables and every entry,
 * one line each, follow on white paper.
 */

export interface ReportStyle {
  primary: string;
  secondary: string;
  /** Suu's dot colour in the header mark and on the tallest bar. */
  dot: string;
  /** Embedded base64 so the PDF never needs the network: fonts as TTF, marks as PNG alpha masks. */
  assets: { fredoka: string; archivo: string; archivoBold: string; markCrescent: string; markDot: string };
  /** Today as `YYYY-MM-DD`, for "made on" and "so far". */
  today: string;
}

/** Mirrors the light palette in src/theme/palette.ts, on white paper so a print uses little ink. */
const C = {
  ink: '#182236',
  soft: '#475268',
  muted: '#565F73',
  line: '#D7DAE0',
  faint: '#E3E5E9',
  wash: '#F0F8FF',
  spent: '#737A8B',
  saved: '#3D9278',
  income: '#15664A',
  expense: '#A72D2F',
  other: '#CFC8B6',
};

// ---- page geometry (mm)
const PAGE_H = 297;
const TOP_FIRST = 14;
const TOP_NEXT = 24;
const LIMIT = 279;
const GAP = 6;

export const esc = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const safeColor = (hex: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? hex : fallback);
const mm = (n: number) => `${Math.round(n * 100) / 100}mm`;

interface Fixed {
  h: number;
  html: string;
}
interface Row extends Fixed {
  /** Never the last thing on a page. */
  keepNext?: boolean;
  /** What to print instead when the row is the first after a page break. */
  onBreak?: string;
}
interface RowsBlock {
  head: Fixed;
  /** Repeats on a continuation page. */
  contHead: Fixed;
  rows: Row[];
}
type Block = Fixed | RowsBlock | { newPage: true };

// ---- formatting
/** Net from the two figures as printed beside it, as Reports works it out, so the sum on the page always adds up. */
const netShown = (incomeMinor: number, spentMinor: number) =>
  roundedMinor(incomeMinor) - roundedMinor(spentMinor);
const entries = (n: number) => plural(n, 'entry', 'entries');
const day = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTH_SHORT[Number(iso.slice(5, 7)) - 1]}`;
const dayMonthYear = (iso: string) => `${day(iso)} ${iso.slice(0, 4)}`;
function weekdayName(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

// ---- building blocks
const fixed = (h: number, html: string): Fixed => ({ h, html });
const heading = (title: string, note = '') =>
  `<div class="h2"><b>${esc(title)}</b><span>${note}</span></div>`;
const dot = (color: string) => `<i class="dot" style="background:${safeColor(color, C.other)}"></i>`;
/** A table row: `cells` are already escaped HTML, laid out by the class's grid. */
const tr = (cls: string, cells: (string | number)[], h = 5.6): Fixed =>
  fixed(
    h,
    `<div class="tr ${cls}" style="height:${mm(h)}">${cells.map((c) => `<span>${c}</span>`).join('')}</div>`
  );
function tableBlock(
  title: string,
  note: string,
  cls: string,
  columns: string[],
  rows: Row[]
): RowsBlock | null {
  if (!rows.length) return null;
  const head = (cont: boolean) =>
    fixed(
      14,
      `${heading(cont ? `${title}, continued` : title, note)}<div class="tr th ${cls}">${columns.map((c) => `<span>${c}</span>`).join('')}</div>`
    );
  return { head: head(false), contHead: head(true), rows };
}

const mark = (s: ReportStyle, size: number) => {
  const layer = (data: string, color: string) =>
    `<i style="background:${color};--m:url(data:image/png;base64,${data})"></i>`;
  return `<span class="mark" style="width:${mm(size)};height:${mm(size)}">${layer(s.assets.markCrescent, safeColor(s.primary, C.ink))}${layer(s.assets.markDot, safeColor(s.dot, C.ink))}</span>`;
};

// ---- the summary page
function header(r: Report, s: ReportStyle): Fixed {
  const running = r.from <= s.today && r.to > s.today;
  const span = running
    ? `${day(r.from)} to ${dayMonthYear(s.today)}, so far`
    : `${dayMonthYear(r.from)} to ${dayMonthYear(r.to)}`;
  return fixed(
    21,
    `<div class="top"><div class="title"><h1>${esc(periodLabel(r.period))}</h1><p>${esc(span)} · ${entries(r.entries.length)} · made ${esc(dayMonthYear(s.today))}</p></div><div class="brand">${mark(s, 9)}<span>yume</span></div></div>`
  );
}

function changeLine(r: Report, now: number, before: number, higherIsGood: boolean): string {
  if (r.incompletePrevious) return `no full ${esc(r.incompletePrevious)} to compare`;
  if (!r.previous || before <= 0) {
    return r.period.kind === 'all' || r.period.kind === 'range' ? '&nbsp;' : 'nothing earlier to compare';
  }
  // "the same days of November 2026" is too long for the column.
  const label = r.previous.label.replace(/^the same days of (\w+) \d{4}$/, 'same days in $1');
  const change = (now - before) / before;
  if (Math.abs(change) < 0.005) return `same as ${esc(label)}`;
  const good = higherIsGood ? change > 0 : change < 0;
  const color = good ? C.income : C.expense;
  return `<b style="color:${color}"><i class="${change > 0 ? 'up' : 'down'}"></i>${esc(formatPctChange(change * 100))} ${change > 0 ? 'more' : 'less'}</b> than ${esc(label)}`;
}

function hero(r: Report): Fixed {
  const cur = r.currency;
  const net = netShown(r.incomeMinor, r.spentMinor);
  // What is left of 100 after the rounded share spent, as the app says it.
  const kept =
    r.incomeMinor > 0
      ? Math.max(0, Math.min(1, (100 - Math.round(((r.incomeMinor - net) / r.incomeMinor) * 100)) / 100))
      : 0;
  const headline =
    net < 0 ? 'Spent more than came in by' : r.incomeMinor > 0 ? 'Kept' : 'No money in, nothing spent';
  const sentence =
    r.incomeMinor <= 0
      ? r.spentMinor > 0
        ? 'No money came in during this period.'
        : '&nbsp;'
      : r.spentMinor <= 0
        ? 'Nothing was spent in this period.'
        : net >= 0
          ? `${sharePct(kept)} of what came in stayed with you.`
          : `${esc(formatMoney(r.spentMinor, cur))} was spent and ${esc(formatMoney(r.incomeMinor, cur))} came in.`;
  const flow =
    r.incomeMinor > 0
      ? `<div class="flow"><i style="flex:${Math.min(r.spentMinor, r.incomeMinor) || 0.001};background:${C.spent}"></i><i style="flex:${Math.max(net, 0) || 0.001};background:${C.saved}"></i></div><div class="keys"><span><i style="background:${C.spent}"></i>Spent ${sharePct(Math.min(1, r.spentMinor / r.incomeMinor))}</span><span><i style="background:${C.saved}"></i>Kept ${sharePct(kept)}</span></div>`
      : `<div class="flow"><i style="flex:1;background:${C.faint}"></i></div><div class="keys"></div>`;
  const side = (label: string, value: number, change: string, color: string) =>
    `<div><small>${label}</small><strong style="color:${color}">${esc(formatMoney(value, cur))}</strong><em>${change}</em></div>`;
  return fixed(
    48,
    `<div class="hero"><div class="big"><small>${headline}</small><strong style="color:${net < 0 ? C.expense : C.ink}">${esc(formatMoney(Math.abs(net), cur))}</strong><em>${sentence}</em></div><div class="io">${side('Money in', r.incomeMinor, changeLine(r, r.previous?.current.incomeMinor ?? 0, r.previous?.incomeMinor ?? 0, true), C.income)}${side('Spent', r.spentMinor, changeLine(r, r.previous?.current.spentMinor ?? 0, r.previous?.spentMinor ?? 0, false), C.ink)}</div>${flow}</div>`
  );
}

function facts(r: Report): Fixed {
  const cell = (label: string, value: string, note: string) =>
    `<div><small>${label}</small><strong>${value}</strong><em>${note}</em></div>`;
  return fixed(
    15,
    `<div class="facts">${cell('Daily average', esc(formatMoney(r.avgPerDayMinor, r.currency)), `over ${plural(r.elapsedDays, 'day')}`)}${cell(
      'Busiest day',
      r.biggestDay ? esc(formatMoney(r.biggestDay.spentMinor, r.currency)) : '—',
      r.biggestDay ? `${weekdayName(r.biggestDay.date)} ${esc(day(r.biggestDay.date))}` : 'nothing spent'
    )}${
      r.noSpendDays != null
        ? cell('No-spend days', String(r.noSpendDays), `of ${r.elapsedDays}`)
        : cell(
            'Entries',
            String(r.entryCount),
            r.transferCount ? `${plural(r.transferCount, 'transfer')} besides` : 'in all'
          )
    }</div>`
  );
}

function whereItWent(r: Report): Fixed {
  const cats = r.spendByCategory;
  if (!cats.length) {
    return fixed(
      34,
      `${heading('Where it went')}<div class="empty"><b>No spending in this period</b><span>Charts and category tables are left out, so the report stays short.</span></div>`
    );
  }
  const top = cats.slice(0, 6);
  const rest = cats.slice(6);
  const total = cats.reduce((sum, c) => sum + c.totalMinor, 0);
  const restTotal = rest.reduce((sum, c) => sum + c.totalMinor, 0);
  const max = top[0].totalMinor || 1;
  const row = (name: string, color: string, value: number) =>
    `<div class="brow">${dot(color)}<span class="nm">${esc(name)}</span><span class="track"><i style="width:${Math.round(Math.min(100, Math.max(1.5, (value / max) * 100)) * 10) / 10}%;background:${safeColor(color, C.other)}"></i></span><span class="pc">${esc(sharePct(value / total))}</span><b>${esc(formatMoney(value, r.currency))}</b></div>`;
  return fixed(
    8 + 6.4 * (top.length + (rest.length ? 1 : 0)),
    heading('Where it went') +
      top.map((c) => row(c.name, c.color, c.totalMinor)).join('') +
      (rest.length ? row(plural(rest.length, 'other category', 'other categories'), C.line, restTotal) : '')
  );
}

function seriesChart(r: Report, s: ReportStyle): Fixed | null {
  if (!r.spendByCategory.length) return null;
  const pts = r.series.points;
  if (!pts.some((p) => p.spentMinor > 0 || p.incomeMinor > 0)) return null;
  const paired = r.series.kind !== 'days';
  const peak = Math.max(1, ...pts.map((p) => Math.max(p.spentMinor, paired ? p.incomeMinor : 0)));
  const AREA = 30;
  const bar = (v: number, color: string) =>
    `<i style="height:${mm(v > 0 ? Math.max(0.6, (v / peak) * AREA) : 0)};background:${color}"></i>`;
  const title = paired
    ? r.series.kind === 'months'
      ? 'Month by month'
      : 'Year by year'
    : 'Spending day by day';
  const note = paired
    ? `<span class="keys"><span><i style="background:${safeColor(s.secondary, C.saved)}"></i>in</span><span><i style="background:${safeColor(s.primary, C.spent)}"></i>spent</span></span>`
    : `tallest bar ${esc(formatMoney(peak, r.currency))}`;
  const cols = pts
    .map((p) =>
      paired
        ? `<div>${bar(p.incomeMinor, safeColor(s.secondary, C.saved))}${bar(p.spentMinor, safeColor(s.primary, C.spent))}</div>`
        : `<div>${bar(p.spentMinor, safeColor(p.spentMinor === peak ? s.dot : s.primary, C.spent))}</div>`
    )
    .join('');
  const labels = pts
    .map((p, i) => `<span>${paired || i === 0 || (i + 1) % 5 === 0 ? esc(p.label) : ''}</span>`)
    .join('');
  return fixed(
    8 + AREA + 6,
    `${heading(title, note)}<div class="chart" style="height:${mm(AREA)}">${cols}</div><div class="axis">${labels}</div>`
  );
}

const line = (name: string, note: string, value: string) =>
  `<div class="line"><span class="nm">${esc(name)}</span><span class="mut">${esc(note)}</span><b>${esc(value)}</b></div>`;

function biggestSpends(r: Report): Fixed | null {
  if (!r.topExpenses.length) return null;
  return fixed(
    8 + 5.6 * r.topExpenses.length,
    heading('Biggest spends') +
      r.topExpenses
        .map((e) =>
          line(
            e.title,
            `${e.times > 1 ? `${e.times} times` : day(e.tx.date)} · ${e.category}`,
            formatMoneyExact(e.tx.amountMinor, r.currency)
          )
        )
        .join('')
  );
}

// ---- the tables
function monthsTable(r: Report): RowsBlock | null {
  if (r.months.length < 2) return null;
  const cur = r.currency;
  const money = (v: number) => esc(formatMoneyDisplay(v, cur));
  const rows: Row[] = r.months.map((m) =>
    tr('months', [
      esc(m.label),
      money(m.incomeMinor),
      money(m.spentMinor),
      `<i class="fig" style="color:${m.netMinor >= 0 ? C.income : C.expense}">${money(netShown(m.incomeMinor, m.spentMinor))}</i>`,
      m.count,
    ])
  );
  const tin = r.months.reduce((sum, m) => sum + m.incomeMinor, 0);
  const tsp = r.months.reduce((sum, m) => sum + m.spentMinor, 0);
  rows.push(
    tr(
      'months total',
      ['Total', money(tin), money(tsp), money(netShown(tin, tsp)), r.months.reduce((n, m) => n + m.count, 0)],
      6.4
    )
  );
  if (tsp < 0) {
    rows.push(
      fixed(
        8,
        `<div class="mut">Refunds exceeded spending by ${esc(formatMoney(-tsp, cur))}. Kept includes this credit.</div>`
      )
    );
  }
  return tableBlock('Month by month', '', 'months', ['Month', 'Money in', 'Spent', 'Kept', 'Entries'], rows);
}

function categoryTable(r: Report): RowsBlock | null {
  const cats = r.spendByCategory;
  if (!cats.length) return null;
  const money = (v: number) => esc(formatMoney(v, r.currency));
  const rows: Row[] = [];
  for (const c of cats) {
    rows.push({
      ...tr(
        'cats main',
        [dot(c.color) + esc(c.name), c.count, money(c.avgMinor), esc(sharePct(c.share)), money(c.totalMinor)],
        6
      ),
      keepNext: c.subs.length > 0,
    });
    for (const sub of c.subs) {
      rows.push(
        tr(
          'cats sub',
          [
            esc(sub.name),
            sub.count,
            sub.count ? money(sub.totalMinor / sub.count) : '',
            '',
            money(sub.totalMinor),
          ],
          4.8
        )
      );
    }
  }
  rows.push(
    tr(
      'cats total',
      [
        'Total spent',
        cats.reduce((n, c) => n + c.count, 0),
        '',
        '100%',
        money(cats.reduce((sum, c) => sum + c.totalMinor, 0)),
      ],
      6.4
    )
  );
  return tableBlock(
    'Spending by category',
    'every subcategory',
    'cats',
    ['Category', 'Entries', 'Average', 'Share', 'Total'],
    rows
  );
}

const incomeTable = (r: Report) =>
  tableBlock(
    'Where money came from',
    '',
    'inc',
    ['Source', 'Entries', 'Share', 'Total'],
    r.incomeByCategory.map((c) =>
      tr('inc', [
        dot(c.color) + esc(c.name),
        c.count,
        esc(sharePct(c.share)),
        esc(formatMoney(c.totalMinor, r.currency)),
      ])
    )
  );

const accountsTable = (r: Report) =>
  tableBlock(
    'Accounts',
    'in and out this period, balance today',
    'acc',
    ['Account', 'In', 'Out', 'Balance'],
    r.accountActivity.map((a) => {
      const figure = (v: number) =>
        a.hidden
          ? esc(formatMaskableMoney(v, { currency: r.currency, masked: true }))
          : esc(formatMoneyDisplay(v, r.currency));
      return tr('acc', [
        esc(a.name),
        a.hidden || a.incomeMinor ? figure(a.incomeMinor) : '—',
        a.hidden || a.spentMinor ? figure(a.spentMinor) : '—',
        figure(a.balanceMinor),
      ]);
    })
  );

function habits(r: Report, s: ReportStyle): Fixed | null {
  if (r.spentMinor <= 0) return null;
  const max = Math.max(1, ...r.weekday.map((d) => d.avgMinor));
  const week = r.weekday
    .map(
      (d) =>
        `<div><em>${d.avgMinor ? esc(formatMoney(d.avgMinor, r.currency)) : '—'}</em><i style="height:${mm(Math.max(0.6, (d.avgMinor / max) * 20))};background:${safeColor(d.avgMinor === max ? s.dot : s.primary, C.spent)}"></i><span>${d.label}</span></div>`
    )
    .join('');
  const often = r.frequent.length
    ? r.frequent.map((f) => line(f.label, `${f.count} times`, formatMoney(f.totalMinor, r.currency))).join('')
    : '<div class="line"><span class="mut">Nothing repeated yet</span></div>';
  return fixed(
    8 + Math.max(31, 5.6 * r.frequent.length),
    `<div class="two"><div>${heading('By weekday', 'average')}<div class="week">${week}</div></div><div>${heading('Most often')}${often}</div></div>`
  );
}

const loansTable = (r: Report) =>
  tableBlock(
    'Loans',
    'still open',
    'loan',
    ['Loan', 'EMI', 'Rate', 'Outstanding'],
    r.loans.map((l) =>
      tr('loan', [
        `${esc(l.counterparty)} <em>${l.direction === 'borrowed' ? 'you borrowed' : 'you lent'}</em>`,
        esc(formatMoney(l.emiAmountMinor, r.currency)),
        `${l.interestRateAnnualBp / 100}%`,
        `<i class="fig" style="color:${l.direction === 'borrowed' ? C.expense : C.income}">${esc(formatMoney(l.outstandingPrincipalMinor, r.currency))}</i>`,
      ])
    )
  );

const peopleTable = (r: Report) =>
  tableBlock(
    'Friends & family',
    'balance today',
    'ppl',
    ['Name', '', 'Amount'],
    r.people.map((p) =>
      tr('ppl', [
        esc(p.name),
        p.balanceMinor > 0 ? 'owes you' : 'you owe',
        `<i class="fig" style="color:${p.balanceMinor > 0 ? C.income : C.expense}">${esc(formatMoney(Math.abs(p.balanceMinor), r.currency))}</i>`,
      ])
    )
  );

// ---- every entry, one line each
function entryAmount(e: ReportEntry): string {
  if (e.hidden) return formatMaskableMoney(e.tx.amountMinor, { currency: e.currency, masked: true });
  const sign = e.tx.type === 'income' ? '+' : e.tx.type === 'expense' ? '−' : '';
  return sign + formatMoneyExact(e.tx.amountMinor, e.currency);
}

function entriesTable(r: Report): RowsBlock | null {
  const dayNet = new Map<string, number>();
  for (const e of r.entries) {
    if (e.currency !== r.currency || e.hidden) continue;
    const t = e.tx;
    const key = t.date.slice(0, 10);
    const effect = t.type === 'expense' ? -t.amountMinor : t.type === 'income' ? t.amountMinor : 0;
    dayNet.set(key, (dayNet.get(key) ?? 0) + effect);
  }
  const rows: Row[] = [];
  let lastDay = '';
  let lastMonth = '';
  for (const e of r.entries) {
    const t = e.tx;
    const date = t.date.slice(0, 10);
    if (r.period.kind !== 'month' && date.slice(0, 7) !== lastMonth) {
      lastMonth = date.slice(0, 7);
      rows.push({
        ...fixed(
          7.4,
          `<div class="mhead">${MONTH_SHORT[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}</div>`
        ),
        keepNext: true,
      });
    }
    const first = date !== lastDay;
    lastDay = date;
    const net = dayNet.get(date);
    const color = t.type === 'income' ? C.income : t.type === 'expense' ? C.ink : C.muted;
    const row = (dated: boolean) =>
      tr(
        dated ? 'ent first' : 'ent',
        [
          dated ? `${weekdayName(date)} ${esc(day(date))}` : '',
          esc(e.name),
          dot(e.color) + esc(e.kind),
          esc(e.account),
          `<i class="fig" style="color:${color}">${esc(entryAmount(e))}</i>`,
          dated && net ? esc(formatMoneyExact(net, r.currency).replace(/^-/, '−')) : '',
        ],
        5
      );
    rows.push({ ...row(first), onBreak: first ? undefined : row(true).html });
  }
  return tableBlock(
    'Every entry',
    `${r.entries.length} in all, newest first`,
    'ent',
    ['Date', 'Entry', 'Category', 'Account', 'Amount', 'Day total'],
    rows
  );
}

// ---- pagination
export function paginate(blocks: Block[]): string[][] {
  const pages: string[][] = [];
  let page: string[] = [];
  let y = 0;
  const fresh = () => {
    page = [];
    pages.push(page);
    y = pages.length === 1 ? TOP_FIRST : TOP_NEXT;
  };
  const put = (b: Fixed) => {
    page.push(`<div class="blk" style="height:${mm(b.h)}">${b.html}</div>`);
    y += b.h;
  };
  fresh();
  for (const b of blocks) {
    if ('newPage' in b) {
      if (page.length) fresh();
      continue;
    }
    // Spacing between blocks, only when something is already on this page.
    if (page.length && y + GAP <= LIMIT) {
      page.push(`<div style="height:${mm(GAP)}"></div>`);
      y += GAP;
    }
    if (!('rows' in b)) {
      if (y + b.h > LIMIT && page.length) fresh();
      put(b);
      continue;
    }
    // Header plus the first two rows must fit, or the section starts on a new page.
    const need = b.head.h + b.rows.slice(0, 2).reduce((sum, row) => sum + row.h, 0);
    if (y + need > LIMIT && page.length) fresh();
    put(b.head);
    b.rows.forEach((row, k) => {
      const next = b.rows[k + 1];
      const needed = row.h + (row.keepNext && next ? next.h : 0);
      if (y + needed > LIMIT) {
        fresh();
        put(b.contHead);
        put(row.onBreak ? { h: row.h, html: row.onBreak } : row);
        return;
      }
      put(row);
    });
  }
  return pages;
}

// ---- assembly
const css = (s: ReportStyle) => `
@font-face{font-family:YF;src:url(data:font/ttf;base64,${s.assets.fredoka}) format('truetype');font-weight:600}
@font-face{font-family:YA;src:url(data:font/ttf;base64,${s.assets.archivo}) format('truetype');font-weight:400}
@font-face{font-family:YA;src:url(data:font/ttf;base64,${s.assets.archivoBold}) format('truetype');font-weight:600}
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html,body{width:210mm;background:#fff}
body{font-family:YA,'Noto Sans',Roboto,sans-serif;font-size:8.2pt;line-height:1.3;color:${C.ink};font-variant-numeric:tabular-nums}
b,strong{font-weight:600}em,.fig{font-style:normal}
.page{position:relative;width:210mm;height:${mm(PAGE_H - 0.4)};overflow:hidden;page-break-after:always;break-after:page}
.page:last-child{page-break-after:auto;break-after:auto}
.content{position:absolute;left:14mm;width:182mm}.blk{overflow:hidden}
.top{display:flex;justify-content:space-between;align-items:flex-start;gap:4mm;border-bottom:.5mm solid ${C.ink};height:20mm}
.title{min-width:0}h1{font-family:YF,YA,sans-serif;font-weight:600;font-size:25pt;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.top p{color:${C.muted};font-size:8.4pt;margin-top:1mm}
.brand{display:flex;align-items:center;gap:2mm;font-family:YF,YA,sans-serif;font-weight:600;font-size:14pt;margin-top:1mm}
.mark{position:relative;display:inline-block;flex:none}.mark i{position:absolute;inset:0;-webkit-mask:var(--m) center/contain no-repeat;mask:var(--m) center/contain no-repeat}
small{display:block;font-size:7.6pt;color:${C.muted}}
.hero{height:48mm;background:${C.wash};border-radius:5mm;padding:5mm 6mm;display:grid;grid-template-columns:1fr 92mm;grid-template-rows:25mm 4mm 6mm;row-gap:1mm}
.big strong{display:block;font-size:30pt;line-height:1.15;white-space:nowrap}.big em,.io em{display:block;color:${C.soft};font-size:7.8pt}
.io{display:grid;grid-template-columns:1fr 1fr;border-left:.25mm solid ${C.line}}.io>div{padding-left:5mm;min-width:0}.io strong{display:block;font-size:15pt;line-height:1.5;white-space:nowrap}.io em{font-size:7pt}
.up,.down{display:inline-block;width:0;height:0;margin-right:.8mm;border-left:.9mm solid transparent;border-right:.9mm solid transparent}.up{border-bottom:1.5mm solid currentColor}.down{border-top:1.5mm solid currentColor}
.flow{grid-column:1/-1;display:flex;gap:.6mm;height:3.4mm;margin-top:.6mm}.flow i{border-radius:1.2mm}
.keys{grid-column:1/-1;display:flex;gap:5mm;font-size:7.2pt;color:${C.soft};align-items:center}.keys>span{display:inline-flex;align-items:center;gap:1.3mm}.keys i{width:2.2mm;height:2.2mm;border-radius:50%}
.h2 .keys{gap:3mm}
.facts{display:grid;grid-template-columns:repeat(3,1fr);height:15mm;border-bottom:.25mm solid ${C.line}}
.facts>div{display:grid;grid-template-columns:auto 1fr;column-gap:2mm;align-content:center;align-items:baseline;border-left:.25mm solid ${C.line};padding-left:4mm}.facts>div:first-child{border:0;padding-left:0}
.facts small{grid-column:1/-1}.facts strong{font-size:13pt}.facts em{font-size:7.2pt;color:${C.muted}}
.h2{height:8mm;display:flex;align-items:flex-start;justify-content:space-between;padding-top:.6mm}.h2>b{font-family:YF,YA,sans-serif;font-size:11.5pt}.h2>span{font-size:7.2pt;color:${C.muted}}
.dot{display:inline-block;width:2.2mm;height:2.2mm;border-radius:50%;margin-right:1.8mm;flex:none}
.brow{height:6.4mm;display:flex;align-items:center}.brow .nm{width:42mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.track{flex:1;height:2.6mm;display:block}.track i{display:block;height:100%;border-radius:1.3mm}.pc{width:14mm;text-align:right;color:${C.muted}}.brow b{width:26mm;text-align:right}
.empty{height:24mm;border:.3mm dashed ${C.line};border-radius:4mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1mm}.empty span{color:${C.muted};font-size:7.6pt}
.chart{display:flex;align-items:flex-end;gap:1mm;border-bottom:.25mm solid ${C.ink}}.chart>div{flex:1;min-width:0;display:flex;align-items:flex-end;justify-content:center;gap:.5mm;height:100%}.chart i{display:block;flex:1;max-width:5mm;border-radius:.7mm .7mm 0 0}
.axis{display:flex;gap:1mm;margin-top:1mm;height:4mm;font-size:6.6pt;color:${C.muted}}.axis span{flex:1;min-width:0;text-align:center;white-space:nowrap}
.line{height:5.6mm;display:flex;align-items:center;gap:3mm;border-bottom:.2mm solid ${C.faint};white-space:nowrap}.line .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}.line b{width:22mm;text-align:right;flex:none}
.mut{color:${C.muted};font-size:7.2pt}
.two{display:grid;grid-template-columns:1fr 1fr;gap:8mm}.two>div{min-width:0}.week{display:grid;grid-template-columns:repeat(7,1fr);gap:1.4mm;align-items:end;height:30mm}.week>div{display:flex;flex-direction:column;justify-content:flex-end;text-align:center;height:100%}.week i{display:block;border-radius:.8mm .8mm 0 0}.week em{font-size:6.2pt;color:${C.soft};margin-bottom:.8mm;white-space:nowrap}.week span{font-size:6.6pt;color:${C.muted};margin-top:.8mm}
.tr{display:grid;column-gap:3mm;align-items:center;border-bottom:.2mm solid ${C.faint};white-space:nowrap}.tr>span{overflow:hidden;text-overflow:ellipsis;min-width:0}.tr em{color:${C.muted};font-size:7pt;margin-left:1.5mm}
.th{height:6mm;color:${C.muted};font-size:7pt;border-bottom:.3mm solid ${C.ink}}
.total{font-weight:600;border-top:.3mm solid ${C.ink};border-bottom:0}
.months{grid-template-columns:1fr 32mm 32mm 32mm 16mm}.months>span:nth-child(n+2){text-align:right}
.cats{grid-template-columns:1fr 18mm 26mm 16mm 28mm}.cats>span:nth-child(n+2){text-align:right}.main{font-weight:600}.sub{color:${C.soft};font-size:7.4pt}.sub>span:first-child{padding-left:4mm}
.inc{grid-template-columns:1fr 18mm 16mm 28mm}.inc>span:nth-child(n+2){text-align:right}
.acc{grid-template-columns:1fr 30mm 30mm 32mm}.acc>span:nth-child(n+2){text-align:right}
.loan{grid-template-columns:1fr 30mm 18mm 32mm}.loan>span:nth-child(n+2){text-align:right}
.ppl{grid-template-columns:1fr 30mm 32mm}.ppl>span:nth-child(n+2){text-align:right}
.mhead{height:7.4mm;display:flex;align-items:flex-end;padding-bottom:1mm;font-family:YF,YA,sans-serif;font-weight:600;font-size:9.5pt;border-bottom:.3mm solid ${C.line}}
.ent{grid-template-columns:18mm 1fr 42mm 37mm 22mm 19mm;font-size:7.6pt}.ent>span:nth-child(n+5){text-align:right}.ent>span:nth-child(3),.ent>span:nth-child(4),.ent>span:nth-child(6){color:${C.muted};font-size:7.2pt}.ent.first{border-top:.25mm solid ${C.line}}.ent.first>span:first-child{font-weight:600}
.run{position:absolute;left:14mm;right:14mm;top:9mm;height:9mm;display:flex;align-items:flex-start;gap:2.5mm;border-bottom:.3mm solid ${C.ink};font-family:YF,YA,sans-serif;font-weight:600;font-size:10.5pt}.run span:last-child{margin-left:auto;color:${C.soft}}
.foot{position:absolute;left:14mm;right:14mm;bottom:8mm;display:flex;justify-content:space-between;font-size:6.6pt;color:${C.muted};border-top:.2mm solid ${C.line};padding-top:1.6mm}
`;

export function buildReportHtml(r: Report, s: ReportStyle): { html: string; pageCount: number } {
  const blocks: (Block | null)[] = [
    header(r, s),
    hero(r),
    facts(r),
    whereItWent(r),
    seriesChart(r, s),
    biggestSpends(r),
    { newPage: true },
    monthsTable(r),
    categoryTable(r),
    incomeTable(r),
    accountsTable(r),
    habits(r, s),
    loansTable(r),
    peopleTable(r),
    entriesTable(r),
  ];
  if (r.otherCurrencyCount > 0) {
    blocks.push(
      fixed(
        11,
        `<div class="mut">Totals count ${esc(r.currency)} only. ${entries(r.otherCurrencyCount)} in other currencies ${r.otherCurrencyCount === 1 ? 'is' : 'are'} listed under Every entry in ${r.otherCurrencyCount === 1 ? 'its' : 'their'} own currency, never added in.</div>`
      )
    );
  }
  const pages = paginate(blocks.filter((b): b is Block => b != null));
  const total = pages.length;
  const run = `<div class="run">${mark(s, 5.5)}<span>${esc(periodLabel(r.period))}</span><span>yume</span></div>`;
  const hiddenNote = r.hideSavings ? ' Savings and investment amounts are hidden.' : '';
  const body = pages
    .map(
      (page, i) =>
        `<section class="page">${i ? run : ''}<div class="content" style="top:${mm(i ? TOP_NEXT : TOP_FIRST)}">${page.join('')}</div><div class="foot"><span>Made on this phone, from your own entries. Nothing was sent anywhere.${hiddenNote}</span><span>Page ${i + 1} of ${total}</span></div></section>`
    )
    .join('');
  return {
    html: `<!doctype html><html><head><meta charset="utf-8"><title>Money report</title><meta name="viewport" content="width=device-width"><style>${css(s)}@page{size:A4;margin:0}</style></head><body>${body}</body></html>`,
    pageCount: total,
  };
}
