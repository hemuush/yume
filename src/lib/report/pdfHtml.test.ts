import fs from 'fs';
import path from 'path';
import { REPORT_ASSETS } from './embeddedAssets';
import { buildReportHtml, esc, paginate, ReportStyle } from './pdfHtml';
import { computeReport } from './reportData';
import { sampleLedger } from '@/test-support/reportFixture';

const style: ReportStyle = {
  primary: '#8FCBFF',
  secondary: '#8FE8C8',
  dot: '#F0876A',
  today: '2026-10-23',
  assets: REPORT_ASSETS,
};
const ledger = sampleLedger();
const report = (period: Parameters<typeof computeReport>[0]['period']) =>
  computeReport({ ...ledger, period, today: '2026-10-23' });

describe('report PDF html', () => {
  it('escapes anything the user typed', () => {
    expect(esc(`<img src=x onerror="a">&'`)).toBe('&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
    const r = report({ kind: 'month', year: 2026, month: 9 });
    r.entries[0] = { ...r.entries[0], name: '<script>alert(1)</script>' };
    const { html } = buildReportHtml(r, style);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert');
  });

  it('numbers every page truthfully', () => {
    const { html, pageCount } = buildReportHtml(report({ kind: 'month', year: 2026, month: 9 }), style);
    expect(pageCount).toBeGreaterThan(2);
    expect((html.match(/<section class="page">/g) ?? []).length).toBe(pageCount);
    expect(html).toContain(`Page ${pageCount} of ${pageCount}`);
    expect(html).toContain('Page 1 of ' + pageCount);
  });

  it('splits long lists across pages without leaving a day header stranded', () => {
    const rows = Array.from({ length: 60 }, (_, i) =>
      i % 5 === 0 ? { h: 7, keepNext: true, html: `<b>H${i}</b>` } : { h: 8.2, html: `<i>R${i}</i>` }
    );
    const head = { h: 8, html: '<h>head</h>' };
    const pages = paginate([{ head, contHead: { h: 8, html: '<h>cont</h>' }, rows }]);
    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages.slice(1)) expect(page[0]).toContain('cont');
    for (const page of pages) expect(page[page.length - 1]).not.toMatch(/<b>H/);
    expect(pages.flat().join('').match(/<i>R/g)).toHaveLength(48);
  });

  it('builds month, year, all-time and empty reports', () => {
    for (const p of [
      { kind: 'month', year: 2026, month: 9 },
      { kind: 'year', year: 2026 },
      { kind: 'all' },
      { kind: 'month', year: 1999, month: 1 },
    ] as const) {
      const { html, pageCount } = buildReportHtml(report(p), style);
      expect(pageCount).toBeGreaterThanOrEqual(1);
      expect(html).toContain('Money report');
    }
  });

  // Not a check: REPORT_PREVIEW_DIR=<folder> writes the pages there to be looked at in a browser.
  const out = process.env.REPORT_PREVIEW_DIR;
  const writePreviews = () => {
    const sets: [string, Parameters<typeof report>[0]][] = [
      ['month', { kind: 'month', year: 2026, month: 9 }],
      ['year', { kind: 'year', year: 2026 }],
      ['empty', { kind: 'month', year: 1999, month: 1 }],
    ];
    for (const [name, p] of sets)
      fs.writeFileSync(path.join(out!, `${name}.html`), buildReportHtml(report(p), style).html);
  };
  if (out) it('writes a preview', writePreviews);
});

it('includes excess refunds in the monthly total and explains the credit', () => {
  const r = report({ kind: 'year', year: 2026 });
  r.months = [
    { label: 'Jan', incomeMinor: 0, spentMinor: 100000, netMinor: -100000, count: 1 },
    { label: 'Feb', incomeMinor: 0, spentMinor: -150000, netMinor: 150000, count: 1 },
  ];
  const { html } = buildReportHtml(r, style);
  expect(html).toMatch(/Total<\/span><span>[^<]*0<\/span><span>−[^<]*500<\/span><span>[^<]*500<\/span>/);
  expect(html).toContain('Refunds exceeded spending by');
});

it('counts the same entries on its cover as in its list, refunds included', () => {
  const r = report({ kind: 'month', year: 2026, month: 9 });
  const refund = { ...r.entries[0], tx: { ...r.entries[0].tx, type: 'income' as const, isRefund: true } };
  r.entries = [...r.entries, refund];
  const { html } = buildReportHtml(r, style);
  expect(html).toContain(`· ${r.entries.length} entries · made`);
  expect(html).toContain(`${r.entries.length} in all`);
});

it('says one transfer, not one transfers', () => {
  const r = { ...report({ kind: 'all' }), transferCount: 1 };
  expect(buildReportHtml(r, style).html).toContain('1 transfer besides');
});

describe('figures on the page', () => {
  const sep = { kind: 'month', year: 2026, month: 9 } as const;
  const rupees = (html: string) => html.replace(/&nbsp;|\u00a0/g, ' ');

  it('prints a net that is the money in less the spending shown beside it', () => {
    // 100.40 shows as 100 and 50.60 as 51, so the net beside them is 49, not the 50 its exact value rounds to.
    const r = { ...report(sep), currency: 'INR', incomeMinor: 10040, spentMinor: 5060, netMinor: 4980 };
    expect(rupees(buildReportHtml(r, style).html)).toMatch(/<small>Kept<\/small><strong[^>]*>₹49</);
  });

  it('never prints a minus in front of zero', () => {
    const r = { ...report(sep), currency: 'INR', incomeMinor: 0, spentMinor: 30, netMinor: -30 };
    expect(buildReportHtml(r, style).html).not.toMatch(/−₹0[<.]/);
  });

  it('shows a tiny share as <1% and caps a huge change, as the app does', () => {
    const r = report(sep);
    r.spendByCategory = [{ ...r.spendByCategory[0], share: 0.002 }];
    r.previous = {
      label: 'Aug 2026',
      spentMinor: 100,
      incomeMinor: 0,
      current: { spentMinor: 500000, incomeMinor: 0 },
    };
    const { html } = buildReportHtml(r, style);
    expect(html).toContain('&lt;1%');
    expect(html).toContain('&gt;999% more</b> than Aug 2026');
  });

  it('gives a day’s total to the paise, like the entries under it', () => {
    const r = report(sep);
    const entry = r.entries.find((e) => e.tx.type === 'expense')!;
    r.currency = 'INR';
    r.entries = [{ ...entry, currency: 'INR', tx: { ...entry.tx, amountMinor: 1250 } }];
    const { html } = buildReportHtml(r, style);
    expect(html).toMatch(/−₹12\.50<\/i><\/span><span>−₹12\.50</);
  });
});

describe('the redesigned pages', () => {
  const sep = { kind: 'month', year: 2026, month: 9 } as const;
  const withSavings = () => {
    const accounts = [...ledger.accounts];
    const categories = [
      ...ledger.categories,
      { ...ledger.categories[0], id: 'sip', name: 'My SIP', isSensitive: true },
    ];
    const saved = {
      ...ledger.transactions[0],
      id: 'sip1',
      categoryId: 'sip',
      amountMinor: 98765_00,
      date: '2026-09-05',
      note: 'Fund',
    };
    const moved = {
      ...ledger.transactions[0],
      id: 'move1',
      type: 'transfer' as const,
      categoryId: null,
      accountId: 'a1',
      toAccountId: 'a4',
      amountMinor: 43210_00,
      date: '2026-09-06',
      note: 'Put away',
    };
    return { ...ledger, accounts, categories, transactions: [...ledger.transactions, saved, moved] };
  };
  const build = (hideSavings: boolean) =>
    buildReportHtml(computeReport({ ...withSavings(), period: sep, today: '2026-10-23', hideSavings }), style)
      .html;

  it('prints savings figures when amounts are not hidden', () => {
    const html = build(false);
    expect(html).toContain('98,765');
    expect(html).toContain('43,210');
    expect(html).toContain('1,50,000');
  });

  it('leaves savings out of the figures and masks them when amounts are hidden', () => {
    const html = build(true);
    expect(html).not.toContain('98,765');
    expect(html).not.toContain('43,210');
    expect(html).not.toContain('1,50,000');
    expect(html).toContain('₹••••');
    expect(html).toContain('Savings and investment amounts are hidden.');
    // The entries themselves stay listed.
    expect(html).toContain('Put away');
    const r = computeReport({ ...withSavings(), period: sep, today: '2026-10-23', hideSavings: true });
    const open = computeReport({ ...ledger, period: sep, today: '2026-10-23' });
    expect(r.spentMinor).toBe(open.spentMinor);
  });

  it('does not compare a year with one whose entries start part-way through', () => {
    const r = computeReport({
      ...ledger,
      period: { kind: 'year', year: 2026 },
      today: '2026-10-23',
      comparison: { spentMinor: 100, incomeMinor: 100 },
      firstMonth: '2025-10',
    });
    expect(r.previous).toBeNull();
    expect(buildReportHtml(r, style).html).toContain('no full 2025 to compare');
  });

  it('folds the same bill, paid again, into one of the biggest spends', () => {
    const rent = {
      ...ledger.transactions[0],
      categoryId: 'bills',
      amountMinor: 28000_00,
      date: '2026-09-03',
      note: 'Flat rent',
    };
    const r = computeReport({
      ...ledger,
      transactions: [...ledger.transactions, { ...rent, id: 'r1' }, { ...rent, id: 'r2' }],
      period: sep,
      today: '2026-10-23',
    });
    expect(r.topExpenses[0]).toMatchObject({ title: 'Flat rent', times: 2 });
    expect(r.topExpenses.filter((e) => e.title === 'Flat rent')).toHaveLength(1);
  });

  it('dates the first row of a continued page', () => {
    const head = { h: 14, html: 'head' };
    const rows = Array.from({ length: 80 }, (_, i) => ({ h: 5, html: `row${i}`, onBreak: `dated${i}` }));
    const pages = paginate([{ head, contHead: head, rows }]);
    expect(pages[1][1]).toContain('dated');
    expect(pages[1][2]).toContain('row');
  });
});
