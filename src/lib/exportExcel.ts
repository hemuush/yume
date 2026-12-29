import * as XLSX from 'xlsx-js-style';
import {
  C,
  FONT_NAME,
  allBorders,
  CellStyle,
  titleStyle,
  subtitleStyle,
  headerStyle,
  bodyStyle,
  totalRowStyle,
  tileLabelStyle,
  tileValueStyle,
  moneyFmt,
  setCell,
  setFormula,
  excelRgb,
  extendRef,
} from './excelStyles';
import type { PersonWithBalance } from '@/db/people';
import { toMajor } from './money';
import { Account, Category, Loan, Transaction } from '@/types';
import { ReportPeriod, inPeriod, periodLabel } from './report/period';
import { computeReport } from './report/reportData';
import { loadReportInput, MAX_EXPORT_TRANSACTIONS } from './report/loadReportInput';
import { INVESTMENT_KIND_LABEL, investTypeLabel, investmentIdsOf } from './investment';

export interface ExportData {
  currency: string;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  loans: Loan[];
  people: PersonWithBalance[];
}

/**
 * Builds the actual styled workbook from already-fetched data — kept pure
 * (no db/file-system calls) so it's straightforward to unit test.
 */
export function buildExportWorkbook(data: ExportData, period: ReportPeriod = { kind: 'all' }): XLSX.WorkBook {
  const { currency, accounts, categories, loans, people } = data;
  // Only the chosen month, year or everything; accounts, loans and people are as they stand today.
  const transactions = data.transactions.filter((t) => inPeriod(t.date, period));
  const moneyStyle = moneyFmt(currency);

  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  // Category and Subcategory as two columns, so a filter on either works.
  const categoryParts = ({ type, categoryId: id }: Transaction): [string, string] => {
    if (!id) return [type === 'transfer' ? 'Transfer' : '', ''];
    const cat = categoryById.get(id);
    if (!cat) return ['Deleted category', ''];
    if (!cat.parentId) return [cat.name, ''];
    const parent = categoryById.get(cat.parentId);
    return parent ? [parent.name, cat.name] : [cat.name, ''];
  };

  const investmentIds = investmentIdsOf(accounts);
  const sorted = [...transactions].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  // Totals add up the default currency only, as every total in the app does: other currencies' amounts have
  // no conversion, so adding them would sum face values. Archived accounts are loaded too so history keeps
  // its currency; the balance headline excludes them. Every entry is listed on the Entries sheet.
  const currencyOf = new Map(accounts.map((a) => [a.id, a.currency]));
  const counted = transactions.filter((t) => (currencyOf.get(t.accountId) ?? currency) === currency);
  // Refunds count against spending, never as income — the same rule as everywhere in the app.
  const totalIncome = counted
    .filter((t) => t.type === 'income' && !t.isRefund)
    .reduce((s, t) => s + t.amountMinor, 0);
  const totalExpense = Math.max(
    0,
    counted.reduce((s, t) => s + (t.type === 'expense' ? t.amountMinor : t.isRefund ? -t.amountMinor : 0), 0)
  );
  const totalBalance = accounts
    .filter((a) => a.currency === currency && !a.archived)
    .reduce((s, a) => s + a.currentBalanceMinor, 0);
  const totalDebt = loans
    .filter((l) => l.direction === 'borrowed' && l.status !== 'closed')
    .reduce((s, l) => s + l.outstandingPrincipalMinor, 0);
  const totalReceivable = loans
    .filter((l) => l.direction === 'lent' && l.status !== 'closed')
    .reduce((s, l) => s + l.outstandingPrincipalMinor, 0);
  const dateRange = sorted.length ? { from: sorted[sorted.length - 1].date, to: sorted[0].date } : null;

  const wb = XLSX.utils.book_new();

  // ---------------------------------------------------------------- Summary
  // A 3-across grid of KPI tiles (like the app's stat tiles on Profile -> You): six numbers at a glance.
  const summary = XLSX.utils.aoa_to_sheet([['', '']]);
  const put = (ref: string, v: string | number, style: CellStyle) => {
    setCell(summary, ref, v, style);
    extendRef(summary, ref);
  };
  const SUMMARY_COLS = 6; // 3 tiles across, 2 columns wide each
  put('A1', period.kind === 'all' ? 'Yume · Financial export' : `Yume · ${periodLabel(period)}`, titleStyle);
  put('A2', `Generated ${new Date().toLocaleString()}`, subtitleStyle);
  summary['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: SUMMARY_COLS - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: SUMMARY_COLS - 1 } },
  ];
  for (let c = 1; c < SUMMARY_COLS; c++) {
    put(XLSX.utils.encode_cell({ r: 0, c }), '', titleStyle);
    put(XLSX.utils.encode_cell({ r: 1, c }), '', subtitleStyle);
  }

  const TILE_BASE_ROW = 3; // one blank row after the banner
  interface Tile {
    label: string;
    /** Minor units. */
    value: number;
    fill: string;
    color: string;
  }
  const putTile = (index: number, tile: Tile) => {
    const colStart = (index % 3) * 2;
    const labelRow = TILE_BASE_ROW + Math.floor(index / 3) * 2;
    const valueRow = labelRow + 1;
    for (const col of [colStart, colStart + 1]) {
      put(
        XLSX.utils.encode_cell({ r: labelRow, c: col }),
        col === colStart ? tile.label : '',
        tileLabelStyle(tile.fill)
      );
      put(
        XLSX.utils.encode_cell({ r: valueRow, c: col }),
        col === colStart ? toMajor(tile.value) : '',
        col === colStart
          ? tileValueStyle(tile.fill, moneyStyle, tile.color)
          : tileValueStyle(tile.fill, '@', tile.color)
      );
    }
    summary['!merges']!.push(
      { s: { r: labelRow, c: colStart }, e: { r: labelRow, c: colStart + 1 } },
      { s: { r: valueRow, c: colStart }, e: { r: valueRow, c: colStart + 1 } }
    );
  };

  const netMinor = totalIncome - totalExpense;
  putTile(0, { label: 'Total income', value: totalIncome, fill: C.incomeTint, color: C.income });
  putTile(1, { label: 'Total expense', value: totalExpense, fill: C.expenseTint, color: C.expense });
  putTile(2, {
    label: 'Net',
    value: netMinor,
    fill: C.surfaceAlt,
    color: netMinor >= 0 ? C.income : C.expense,
  });
  putTile(3, {
    label: 'Combined balance',
    value: totalBalance,
    fill: C.surfaceAlt,
    color: totalBalance >= 0 ? C.ink : C.expense,
  });
  putTile(4, { label: 'Outstanding debt', value: totalDebt, fill: C.expenseTint, color: C.expense });
  putTile(5, { label: 'Owed to you', value: totalReceivable, fill: C.incomeTint, color: C.income });

  const footerRow = TILE_BASE_ROW + 5; // one blank row after the two tile rows
  put(
    XLSX.utils.encode_cell({ r: footerRow, c: 0 }),
    `${transactions.length} ${transactions.length === 1 ? 'entry' : 'entries'} exported` +
      (dateRange ? ` · ${dateRange.from} to ${dateRange.to}` : ' · no entries') +
      ' · Exported from Yume · a point-in-time snapshot of your own on-device data.',
    { font: { name: FONT_NAME, italic: true, sz: 9.5, color: { rgb: C.textMuted } } }
  );
  summary['!cols'] = Array.from({ length: SUMMARY_COLS }, () => ({ wch: 18 }));
  // Banner rows tall enough to read as a header; tile label rows short and value rows tall, so each
  // label/value pair reads as one tile.
  summary['!rows'] = [
    { hpt: 26 },
    { hpt: 20 },
    { hpt: 6 },
    { hpt: 16 },
    { hpt: 26 },
    { hpt: 16 },
    { hpt: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, summary, 'Summary');

  // ----------------------------------------------------------- Entries
  // Money in, Money out and Transfer are separate columns so Excel can sum each. A refund is negative
  // money out, so the Money out total is the spending the Summary shows, as everywhere in the app.
  const txHeaders = [
    'Date',
    'Type',
    'Account',
    'To account',
    'Category',
    'Subcategory',
    'Money in',
    'Money out',
    'Transfer',
    'Note',
    'Currency',
  ];
  const IN = 6;
  const OUT = 7;
  const MOVE = 8;
  const transactionCurrencies = new Set(sorted.map((t) => currencyOf.get(t.accountId) ?? currency));
  const mixedCurrencies = transactionCurrencies.size > 1;
  const transactionMoneyStyle = moneyFmt([...transactionCurrencies][0] ?? currency);
  // Local midnight: the sheet writer reads a date's local fields, so a UTC one gained a time or fell a day back.
  const toDate = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const txRows: (string | number | Date)[][] = sorted.map((t) => {
    const [cat, sub] = categoryParts(t);
    const major = toMajor(t.amountMinor);
    return [
      toDate(t.date),
      t.isRefund
        ? 'Refund'
        : (investTypeLabel(t, investmentIds) ?? t.type[0].toUpperCase() + t.type.slice(1)),
      accountName.get(t.accountId) ?? 'Deleted account',
      t.toAccountId ? (accountName.get(t.toAccountId) ?? 'Deleted account') : '',
      cat,
      sub,
      t.type === 'income' && !t.isRefund ? major : '',
      t.type === 'expense' ? major : t.isRefund ? -major : '',
      t.type === 'transfer' ? major : '',
      t.note ?? '',
      currencyOf.get(t.accountId) ?? currency,
    ];
  });
  const txSheet = XLSX.utils.aoa_to_sheet([txHeaders, ...txRows], { cellDates: true });
  for (let c = 0; c < txHeaders.length; c++) {
    txSheet[XLSX.utils.encode_cell({ r: 0, c })].s = headerStyle();
  }
  txRows.forEach((row, i) => {
    const shaded = i % 2 === 1;
    for (let c = 0; c < row.length; c++) {
      const ref = XLSX.utils.encode_cell({ r: i + 1, c });
      if (c === 0) {
        txSheet[ref] = {
          t: 'd',
          v: row[0] as Date,
          z: 'yyyy-mm-dd',
          s: bodyStyle(shaded, { numFmt: 'yyyy-mm-dd' }),
        };
      } else if (c === IN || c === OUT || c === MOVE) {
        if (row[c] === '') {
          // A blank cell, not a zero, so empty columns stay quiet and still sum.
          txSheet[ref] = { t: 's', v: '', s: bodyStyle(shaded) };
          continue;
        }
        const color = c === IN ? C.income : c === OUT ? C.expense : C.ink;
        txSheet[ref].s = bodyStyle(shaded, {
          numFmt: moneyFmt(currencyOf.get(sorted[i].accountId) ?? currency),
          font: { color: { rgb: color }, bold: true },
          alignment: { horizontal: 'right' },
        });
      } else {
        txSheet[ref].s = bodyStyle(shaded);
      }
    }
  });
  const totalRowIdx = txRows.length + 1; // 0-based row after the last data row
  const lastDataRow = txRows.length; // 1-based Excel row of the last data row
  setCell(
    txSheet,
    XLSX.utils.encode_cell({ r: totalRowIdx, c: 0 }),
    mixedCurrencies
      ? 'Mixed currencies, so no combined total'
      : 'Totals of the entries listed (follows any filter)',
    totalRowStyle()
  );
  for (let c = 1; c < txHeaders.length; c++) {
    setCell(txSheet, XLSX.utils.encode_cell({ r: totalRowIdx, c }), '', totalRowStyle());
  }
  if (!mixedCurrencies && txRows.length > 0) {
    for (const col of [IN, OUT, MOVE]) {
      const letter = XLSX.utils.encode_col(col);
      setFormula(
        txSheet,
        XLSX.utils.encode_cell({ r: totalRowIdx, c: col }),
        `SUBTOTAL(9,${letter}2:${letter}${lastDataRow + 1})`,
        // The cached value must be what the formula itself yields, or a viewer that doesn't recalculate shows
        // a different total than Excel does.
        txRows.reduce((sum, row) => sum + (typeof row[col] === 'number' ? (row[col] as number) : 0), 0),
        totalRowStyle({ numFmt: transactionMoneyStyle, alignment: { horizontal: 'right' } })
      );
    }
  }
  txSheet['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: totalRowIdx, c: txHeaders.length - 1 },
  });
  txSheet['!autofilter'] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: Math.max(lastDataRow, 1), c: txHeaders.length - 1 },
    }),
  };
  txSheet['!cols'] = [
    { wch: 12 },
    { wch: 10 },
    { wch: 16 },
    { wch: 16 },
    { wch: 20 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 32 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(wb, txSheet, 'Entries');

  // --------------------------------------------------------------- Accounts
  // Tracked (investment) accounts add what was put in and the gain; the balance column is then their value.
  const hasTracked = accounts.some((a) => a.investment);
  // "Set actual balance" is part of a balance and of no entry, so what it added gets a column of its own, last.
  const hasCorrected = accounts.some((a) => a.correctedMinor);
  const accHeaders = [
    'Account',
    'Type',
    'Balance',
    'Currency',
    ...(hasTracked ? ['Invested', 'Gain', 'Kind', 'Money comes from'] : []),
    ...(hasCorrected ? ['Balance corrections'] : []),
  ];
  const correctedCol = hasCorrected ? accHeaders.length - 1 : -1;
  const accRows = accounts.map((a) => [
    a.name,
    // Marked, as the Combined balance on the Summary leaves archived accounts out.
    (a.investment ? 'investment' : a.type.replace('_', ' ')) + (a.archived ? ' (archived)' : ''),
    toMajor(a.currentBalanceMinor),
    a.currency,
    ...(hasTracked
      ? [
          a.investment ? toMajor(a.investment.investedMinor) : '',
          a.investment?.gainMinor != null ? toMajor(a.investment.gainMinor) : '',
          a.investment?.kind ? INVESTMENT_KIND_LABEL[a.investment.kind] : '',
          (a.investment?.fundingAccountId && accountName.get(a.investment.fundingAccountId)) || '',
        ]
      : []),
    ...(hasCorrected ? [a.correctedMinor ? toMajor(a.correctedMinor) : ''] : []),
  ]);
  const accSheet = XLSX.utils.aoa_to_sheet([accHeaders, ...accRows]);
  for (let c = 0; c < accHeaders.length; c++) accSheet[XLSX.utils.encode_cell({ r: 0, c })].s = headerStyle();
  accRows.forEach((row, i) => {
    const shaded = i % 2 === 1;
    const negative = accounts[i].currentBalanceMinor < 0;
    for (let c = 0; c < row.length; c++) {
      const ref = XLSX.utils.encode_cell({ r: i + 1, c });
      accSheet[ref].s =
        c === 2 || c === correctedCol || (hasTracked && (c === 4 || c === 5))
          ? bodyStyle(shaded, {
              numFmt: moneyFmt(accounts[i].currency),
              font: { color: { rgb: c === 2 && negative ? C.expense : C.ink }, bold: c === 2 },
              alignment: { horizontal: 'right' },
            })
          : bodyStyle(shaded);
    }
  });
  accSheet['!autofilter'] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: Math.max(accRows.length, 1), c: accHeaders.length - 1 },
    }),
  };
  accSheet['!cols'] = [
    { wch: 20 },
    { wch: 14 },
    { wch: 16 },
    { wch: 10 },
    ...(hasTracked ? [{ wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 18 }] : []),
    ...(hasCorrected ? [{ wch: 19 }] : []),
  ];
  XLSX.utils.book_append_sheet(wb, accSheet, 'Accounts');

  // ------------------------------------------------------------- Categories
  const catTotals = new Map<
    string,
    { name: string; kind: string; total: number; count: number; color: string }
  >();
  for (const t of counted) {
    if (t.type === 'transfer' || !t.categoryId) continue;
    const cat = categoryById.get(t.categoryId);
    const topId = cat?.parentId ?? t.categoryId;
    const top = categoryById.get(topId);
    const key = topId;
    const name = top?.name ?? cat?.name ?? 'Deleted category';
    const color = top?.color ?? cat?.color ?? C.textMuted;
    // A refund lowers its spending category's total and isn't an entry of its own (as in Reports).
    const kind = t.isRefund ? 'expense' : t.type;
    const amount = t.isRefund ? -t.amountMinor : t.amountMinor;
    const count = t.isRefund ? 0 : 1;
    const existing = catTotals.get(key);
    if (existing) {
      existing.total += amount;
      existing.count += count;
    } else {
      catTotals.set(key, { name, kind, total: amount, count, color });
    }
  }
  // A category whose refunds outweigh its spending shows nothing, never a negative total.
  const catRowsData = [...catTotals.values()]
    .filter((c) => c.total > 0)
    .sort((a, b) => (a.kind === b.kind ? b.total - a.total : a.kind === 'expense' ? -1 : 1));
  // A leading colour-swatch column using each category's stored `color`, the same hex as its chips and icon
  // badges in the app, so the sheet ties back to how the category looks in Yume.
  const kindTotal = (kind: string) =>
    catRowsData.filter((c) => c.kind === kind).reduce((n, c) => n + c.total, 0);
  const catHeaders = ['', 'Category', 'Kind', 'Total', 'Entries', 'Share'];
  const catSheet = XLSX.utils.aoa_to_sheet([
    catHeaders,
    ...catRowsData.map((c) => ['', c.name, c.kind, toMajor(c.total), c.count, c.total / kindTotal(c.kind)]),
  ]);
  for (let c = 0; c < catHeaders.length; c++) catSheet[XLSX.utils.encode_cell({ r: 0, c })].s = headerStyle();
  catRowsData.forEach((c, i) => {
    const shaded = i % 2 === 1;
    const amountColor = c.kind === 'income' ? C.income : C.expense;
    for (let col = 0; col < 6; col++) {
      const ref = XLSX.utils.encode_cell({ r: i + 1, c: col });
      if (col === 0) {
        catSheet[ref].s = {
          fill: { fgColor: { rgb: excelRgb(c.color) }, patternType: 'solid' },
          border: allBorders(C.borderSoft),
        };
      } else if (col === 3) {
        catSheet[ref].s = bodyStyle(shaded, {
          numFmt: moneyStyle,
          font: { color: { rgb: amountColor }, bold: true },
          alignment: { horizontal: 'right' },
        });
      } else if (col === 5) {
        catSheet[ref].s = bodyStyle(shaded, { numFmt: '0%', alignment: { horizontal: 'right' } });
      } else {
        catSheet[ref].s = bodyStyle(shaded, col === 4 ? { alignment: { horizontal: 'right' } } : undefined);
      }
    }
  });
  catSheet['!autofilter'] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: Math.max(catRowsData.length, 1), c: catHeaders.length - 1 },
    }),
  };
  catSheet['!cols'] = [{ wch: 3 }, { wch: 24 }, { wch: 10 }, { wch: 16 }, { wch: 14 }, { wch: 9 }];
  XLSX.utils.book_append_sheet(wb, catSheet, 'Categories');

  // ----------------------------------------------------------------- Months
  // A year or everything, month by month: the same figures the PDF's table shows.
  if (period.kind !== 'month') {
    const months = computeReport({ ...data, period, today: '9999-12-31' }).months;
    if (months.length > 0) {
      const monthHeaders = ['Month', 'Money in', 'Spent', 'Net', 'Entries'];
      const monthSheet = XLSX.utils.aoa_to_sheet([
        monthHeaders,
        ...months.map((m) => [
          m.label,
          toMajor(m.incomeMinor),
          toMajor(m.spentMinor),
          toMajor(m.netMinor),
          m.count,
        ]),
      ]);
      for (let c = 0; c < monthHeaders.length; c++)
        monthSheet[XLSX.utils.encode_cell({ r: 0, c })].s = headerStyle();
      months.forEach((m, i) => {
        const shaded = i % 2 === 1;
        for (let c = 0; c < monthHeaders.length; c++) {
          const ref = XLSX.utils.encode_cell({ r: i + 1, c });
          monthSheet[ref].s =
            c === 0
              ? bodyStyle(shaded)
              : c === 4
                ? bodyStyle(shaded, { alignment: { horizontal: 'right' } })
                : bodyStyle(shaded, {
                    numFmt: moneyStyle,
                    font: {
                      color: { rgb: c === 3 ? (m.netMinor >= 0 ? C.income : C.expense) : C.ink },
                      bold: c === 3,
                    },
                    alignment: { horizontal: 'right' },
                  });
        }
      });
      monthSheet['!cols'] = [{ wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 10 }];
      XLSX.utils.book_append_sheet(wb, monthSheet, 'Months');
    }
  }

  // ----------------------------------------------------------------- Loans
  if (loans.length > 0) {
    const loanHeaders = ['Counterparty', 'Direction', 'Principal', 'Outstanding', 'EMI', 'Rate %', 'Status'];
    const loanSheet = XLSX.utils.aoa_to_sheet([
      loanHeaders,
      ...loans.map((l) => [
        l.counterparty,
        l.direction === 'borrowed' ? 'Borrowed' : 'Lent',
        toMajor(l.principalMinor),
        toMajor(l.outstandingPrincipalMinor),
        toMajor(l.emiAmountMinor),
        l.interestRateAnnualBp / 100,
        l.status[0].toUpperCase() + l.status.slice(1),
      ]),
    ]);
    for (let c = 0; c < loanHeaders.length; c++)
      loanSheet[XLSX.utils.encode_cell({ r: 0, c })].s = headerStyle();
    loans.forEach((l, i) => {
      const shaded = i % 2 === 1;
      const color = l.direction === 'borrowed' ? C.expense : C.income;
      for (let c = 0; c < loanHeaders.length; c++) {
        const ref = XLSX.utils.encode_cell({ r: i + 1, c });
        if (c === 2 || c === 3 || c === 4) {
          loanSheet[ref].s = bodyStyle(shaded, {
            numFmt: moneyStyle,
            font: { color: { rgb: color }, bold: c === 3 },
            alignment: { horizontal: 'right' },
          });
        } else if (c === 5) {
          loanSheet[ref].s = bodyStyle(shaded, { numFmt: '0.00"%"', alignment: { horizontal: 'right' } });
        } else {
          loanSheet[ref].s = bodyStyle(shaded);
        }
      }
    });
    loanSheet['!autofilter'] = {
      ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: loans.length, c: loanHeaders.length - 1 } }),
    };
    loanSheet['!cols'] = [
      { wch: 22 },
      { wch: 11 },
      { wch: 14 },
      { wch: 14 },
      { wch: 12 },
      { wch: 9 },
      { wch: 10 },
    ];
    XLSX.utils.book_append_sheet(wb, loanSheet, 'Loans');
  }

  // ---------------------------------------------------------- Friends & Family
  if (people.length > 0) {
    const peopleHeaders = ['Name', 'Balance', 'Status'];
    const peopleSheet = XLSX.utils.aoa_to_sheet([
      peopleHeaders,
      ...people.map((p) => [
        p.name,
        toMajor(Math.abs(p.balanceMinor)),
        p.balanceMinor > 0 ? 'Owes you' : p.balanceMinor < 0 ? 'You owe' : 'Settled',
      ]),
    ]);
    for (let c = 0; c < peopleHeaders.length; c++)
      peopleSheet[XLSX.utils.encode_cell({ r: 0, c })].s = headerStyle();
    people.forEach((p, i) => {
      const shaded = i % 2 === 1;
      const color = p.balanceMinor >= 0 ? C.income : C.expense;
      for (let c = 0; c < peopleHeaders.length; c++) {
        const ref = XLSX.utils.encode_cell({ r: i + 1, c });
        peopleSheet[ref].s =
          c === 1
            ? bodyStyle(shaded, {
                numFmt: moneyStyle,
                font: { color: { rgb: color }, bold: true },
                alignment: { horizontal: 'right' },
              })
            : bodyStyle(shaded, c === 2 ? { font: { color: { rgb: color } } } : undefined);
      }
    });
    peopleSheet['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: people.length, c: peopleHeaders.length - 1 },
      }),
    };
    peopleSheet['!cols'] = [{ wch: 20 }, { wch: 16 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, peopleSheet, 'Friends & family');
  }

  return wb;
}

export { MAX_EXPORT_TRANSACTIONS };

/** Fetches everything the workbook needs, builds it for the period, and returns the raw bytes ready to write. */
export async function generateExportWorkbookBytes(
  period: ReportPeriod = { kind: 'all' }
): Promise<Uint8Array> {
  const wb = buildExportWorkbook(await loadReportInput(period), period);
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array', cellDates: true });
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}
