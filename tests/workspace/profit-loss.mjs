import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const out = mkdtempSync(join(tmpdir(), 'profit-loss-'));
try {
  execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), 'lib/accounting/profit-loss.ts', '--target', 'ES2020', '--module', 'commonjs', '--skipLibCheck', '--outDir', out], { cwd: new URL('../../', import.meta.url) });
  const { summarizeProfitLoss, priorYearDate, isIsoDate } = require(join(out, 'profit-loss.js'));
  const { computeAccountingBooks } = require(join(out, 'engine.js'));
  const account = (id, classification, sub_classification, account_name = id) => ({ id, classification, sub_classification, account_name, account_code: id, is_active: true, is_reviewed: true });
  const accounts = [account('cash','asset','current','Bank cash'), account('sales','revenue','operating_revenue'), account('discount','revenue','contra_revenue'), account('other','revenue','other_income'), account('advance','liability','current','Customer Advances'), account('direct','expense','direct_cost'), account('opex','expense','operating_expense'), account('finance','expense','finance_fx_cost','Interest Expense'), account('tax','expense','operating_expense','Current Income Tax Expense')];
  const journals = [], lines = [];
  const post = (date, debit, credit, amount, status = 'posted', currency = 'USD') => {
    const id = String(journals.length + 1);
    journals.push({ id, journal_no: id, entry_date: date, status, currency, reporting_currency: 'USD' });
    lines.push({id: `${id}d`, journal_id:id, line_no:1, account_id:debit, debit:amount, credit:0, tx_debit:currency === 'ZWG' ? amount*25 : amount}, {id:`${id}c`, journal_id:id, line_no:2, account_id:credit, debit:0, credit:amount});
  };
  post('2025-01-01','cash','sales',30);
  post('2026-01-01','cash','sales',100);
  post('2026-02-03','discount','cash',10);
  post('2026-02-05','cash','other',7,'posted','ZWG');
  post('2026-02-05','cash','advance',200);
  post('2026-02-07','direct','cash',22);
  post('2026-02-09','opex','cash',13);
  post('2026-02-10','finance','cash',2);
  post('2026-02-11','tax','cash',5);
  post('2026-02-12','cash','sales',1000,'draft');
  post('2026-04-01','cash','sales',1000);
  const books = computeAccountingBooks({accounts,journals,lines,fromDate:'2026-01-01',toDate:'2026-03-31'});
  const s = summarizeProfitLoss(books);
  assert.deepEqual([s.salesRevenue, s.totalExpenses, s.grossProfit, s.profitBeforeTax, s.netProfit], [90, 42, 68, 60, 55]);
  assert.equal(s.netProfit, books.netProfitPeriod);
  assert.equal(s.sum(s.groups.finance),2);
  assert.equal(s.sum(s.groups.tax),5);
  const previous = computeAccountingBooks({accounts,journals,lines,fromDate:priorYearDate('2026-01-01'),toDate:priorYearDate('2026-03-31')});
  assert.equal(summarizeProfitLoss(previous).netProfit,30);
  assert.equal(priorYearDate('2024-02-29'),'2023-02-28');
  assert.equal(isIsoDate('2026-02-29'),false);
  assert.equal(isIsoDate('2024-02-29'),true);
  console.log('PASS: posted-only sales and expenses, discounts, customer advances excluded, translated foreign currency, tax, finance costs, prior year and leap dates.');
} finally {
  rmSync(out, {recursive:true,force:true});
}
