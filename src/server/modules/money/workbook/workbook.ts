import fs from 'fs/promises';
import path from 'path';
import { formatMoment } from '@shared/time';
import { writeAnalysis } from './analysis';
import { loadReport, LOG_ROWS, type ReportData } from './load';
import { body, Layout, Report, STYLES } from './parts';
import { writeRecords } from './records';

const ORDER = [
  'Contents', 'Insights', 'Summary',
  'Egg Production', 'Money', 'Sales & Customers', 'Time Patterns', 'Flock', 'Stores & Buying', 'Health', 'Team', 'Data Quality',
  'Daily Record', 'Egg Records', 'Sales', 'Payments', 'Expenses', 'Cash Closes', 'Customers', 'Birds by Place', 'Flock Records', 'Batches', 'Vaccines & Medicines', 'Dose Schedule', 'Treatments',
  'Stock Items', 'Stock Records', 'Purchases', 'Suppliers', 'Attendance', 'Staff', 'Egg Prices', 'Activity Log',
];

const NOTES: [string, string][] = [
  ['Trays', 'A tray is 30 eggs. 52 14/30 means 52 trays and 14 eggs. Egg Records also has single eggs.'],
  ['In the sums', 'Yes: counted in every total. No: cancelled, not paid, or given back. Earlier: paid before these days, but still open.'],
  ['Money in', 'Cash and M-Pesa received, less money given back on the day it was given back.'],
  ['Left over', 'Money in less money spent. It is not profit: feed bought today may last for weeks.'],
  ['Corrections', 'What a count of the store changed, and eggs moved to or from the held pile.'],
  ['Held eggs', 'Eggs kept from sale because of a medicine\'s withdrawal period. They are not part of the store.'],
  ['As it is now', 'Birds, stock, customers, staff and doses due are as they were when this file was made. The rest is for the chosen days.'],
  ['Times', 'All days and times are Nairobi time.'],
  ['Private details', 'Phone numbers and emails are masked. Passwords and PINs are never in this file.'],
  ['Formulas', 'Totals and charts are live: correct a record and they follow. The app itself does not change.'],
  ['Limits', `The activity log has the latest ${LOG_ROWS.toLocaleString('en-KE')} entries. All other lists are complete.`],
  ['Tax', 'This is what the farm recorded. It is not a tax invoice or a tax return.'],
];

/** The farm's report as an Excel workbook, from data already loaded. */
export async function buildWorkbook(d: ReportData, made = new Date()): Promise<Buffer> {
  const day = (iso: string) => iso.split('-').reverse().join('/');
  const report = new Report(d.business.name, `Made ${formatMoment(made)} (Nairobi time) for ${d.from === d.to ? day(d.from) : `${day(d.from)} to ${day(d.to)}`}`);
  writeAnalysis(report, writeRecords(report, d), d);

  const contents = report.page('overview', 'Contents', 'Farm Report', '', 'Click a sheet\'s name to go there.', [26, 84, 10, 16]);
  report.listing.pop();
  const place = (name: string) => ORDER.indexOf(name);
  report.book.sheets.sort((a, b) => place(a.name) - place(b.name));
  report.listing.sort((a, b) => place(a.sheet) - place(b.sheet));

  const layout = new Layout(contents);
  for (const [group, title] of [['overview', 'Overview'], ['analysis', 'Analysis'], ['records', 'Records']] as const) {
    layout.heading(title, 3);
    ['Sheet', 'What it holds', 'Rows'].forEach((h, i) => contents.set(layout.r, i + 1, h, i === 2 ? STYLES.HEADING_RIGHT : STYLES.HEADING));
    layout.r += 1;
    report.listing.filter((l) => l.group === group).forEach((l, i) => {
      const striped = i % 2 === 1;
      contents.set(layout.r, 1, l.sheet, { ...STYLES.LINK, fill: striped ? 'F8FAF9' : undefined });
      contents.link(layout.r, 1, l.sheet);
      contents.set(layout.r, 2, l.holds, body({ striped, align: 'left' }));
      contents.set(layout.r, 3, l.rows, body({ striped, format: '#,##0', align: 'right' }));
      layout.r += 1;
    });
    layout.r += 1;
  }
  layout.heading('What the words mean', 3);
  NOTES.forEach(([word, meaning], i) => {
    const striped = i % 2 === 1;
    contents.set(layout.r, 1, word, body({ striped, bold: true }));
    contents.set(layout.r, 2, meaning, body({ striped, align: 'left', wrap: true }));
    contents.set(layout.r, 3, null, body({ striped }));
    contents.height(layout.r, meaning.length > 88 ? 29 : 16.5);
    layout.r += 1;
  });
  contents.scale = null;
  contents.breaks = [];
  // The report is just as good without its logo.
  const logo = await fs.readFile(path.join(process.cwd(), 'public', 'logo.png')).catch(() => null);
  if (logo) contents.picture = { data: logo, col: 4, row: 4, size: 96 };
  contents.widths[3] = 15;
  return report.book.file(made);
}

export const reportWorkbook = async (from: string, to: string) => buildWorkbook(await loadReport(from, to));
