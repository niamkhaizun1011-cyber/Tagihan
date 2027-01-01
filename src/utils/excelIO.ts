import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import type { CustomerGroup, ExportOptions, InvoiceRecord, ParsedWorkbook } from '../types/invoice';
import { computeSummary, formatDateID, formatInvoiceNo } from './invoiceLogic';

/**
 * Reads an uploaded .xlsx, .xls, .csv, or .ods file into raw 2D arrays per sheet.
 * Preserves formatted text where helpful while keeping real Date objects & numbers intact.
 */
export async function readExcelFile(file: File): Promise<ParsedWorkbook> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: false,
    cellNF: true,
    cellText: false,
  });

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('File tidak memiliki sheet yang dapat dibaca.');
  }

  const sheets = workbook.SheetNames.map((name) => {
    const ws = workbook.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: true,
      raw: true,
    });
    return { name, rows };
  });

  return {
    fileName: file.name,
    sheets,
  };
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function hexToArgb(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) return `FF${clean.toUpperCase()}`;
  return 'FF61A824';
}

const THIN_GRID_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  left: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  right: { style: 'thin', color: { argb: 'FFBFBFBF' } },
};

const RUPIAH_NUMFMT = '"Rp"* #,##0;("Rp"* #,##0);"Rp"* "-"';

function isoToExcelDate(isoDate: string): Date | string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

/**
 * Exports filtered and grouped invoices to a richly styled .xlsx workbook matching
 * the user's attached Excel screenshot (green banner date, customer name on first row,
 * live =SUM() subtotal on last row of each group, crisp borders, Rp accounting format).
 */
export async function exportGroupedExcel(
  groups: CustomerGroup[],
  options: ExportOptions,
  fileName: string
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Ubah Format Tagihan';
  wb.created = new Date();

  const ws = wb.addWorksheet('Rekap Tagihan', {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
  });

  // Column widths closely matching the screenshot proportions
  ws.columns = [
    { key: 'customer', width: 22 },
    { key: 'date', width: 15 },
    { key: 'invoiceNo', width: 14 },
    { key: 'amount', width: 20 },
    { key: 'subtotal', width: 20 },
  ];

  const baseFont: Partial<ExcelJS.Font> = { name: 'Calibri', size: 11, color: { argb: 'FF111111' } };

  // Row 1: Green banner across A1:E1
  if (options.bannerDate) {
    ws.mergeCells('A1:E1');
    const bannerCell = ws.getCell('A1');
    bannerCell.value = formatDateID(options.bannerDate);
    bannerCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF111111' } };
    bannerCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: hexToArgb(options.bannerColor) },
    };
    bannerCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws.getRow(1).height = 24;
  }

  // Blank row after green banner
  const spacerAfterBanner = ws.addRow(['', '', '', '', '']);
  spacerAfterBanner.height = 14;
  for (let c = 1; c <= 5; c++) {
    spacerAfterBanner.getCell(c).border = THIN_GRID_BORDER;
  }

  if (options.showColumnHeaders) {
    const headerRow = ws.addRow(['Pelanggan', 'Tanggal', 'No. Faktur', 'Nominal', 'Subtotal']);
    headerRow.height = 21;
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1F2937' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF3F4F6' },
      };
      cell.border = THIN_GRID_BORDER;
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNumber >= 4 ? 'right' : 'left',
      };
    });
  }

  const subtotalRowNumbers: number[] = [];

  groups.forEach((group, gIdx) => {
    const groupStartRow = ws.rowCount + 1;

    group.invoices.forEach((inv, iIdx) => {
      const isFirst = iIdx === 0;
      const isLast = iIdx === group.invoices.length - 1;
      const row = ws.addRow([
        isFirst ? group.customer : '',
        isoToExcelDate(inv.date),
        formatInvoiceNo(inv.invoiceNo, options.shortInvoiceNo),
        inv.amount,
        null,
      ]);
      row.height = 20;

      // Customer cell
      const c1 = row.getCell(1);
      c1.font = baseFont;
      c1.alignment = { vertical: 'middle', horizontal: 'left' };
      c1.border = THIN_GRID_BORDER;

      // Date cell
      const c2 = row.getCell(2);
      c2.font = baseFont;
      c2.numFmt = 'dd/mm/yyyy';
      c2.alignment = { vertical: 'middle', horizontal: 'left' };
      c2.border = THIN_GRID_BORDER;

      // Invoice No cell (keep leading zeros as text)
      const c3 = row.getCell(3);
      c3.font = baseFont;
      c3.numFmt = '@';
      c3.alignment = { vertical: 'middle', horizontal: 'left' };
      c3.border = THIN_GRID_BORDER;

      // Amount cell
      const c4 = row.getCell(4);
      c4.font = baseFont;
      c4.numFmt = RUPIAH_NUMFMT;
      c4.alignment = { vertical: 'middle', horizontal: 'right' };
      c4.border = THIN_GRID_BORDER;

      // Subtotal cell (live Excel formula on last row of group)
      const c5 = row.getCell(5);
      c5.font = baseFont;
      c5.numFmt = RUPIAH_NUMFMT;
      c5.alignment = { vertical: 'middle', horizontal: 'right' };
      c5.border = THIN_GRID_BORDER;

      if (isLast) {
        const groupEndRow = row.number;
        c5.value = {
          formula: `SUM(D${groupStartRow}:D${groupEndRow})`,
          result: group.subtotal,
        };
        subtotalRowNumbers.push(groupEndRow);
      }
    });

    // Separator blank rows between customer groups
    if (gIdx < groups.length - 1 && options.blankRowsBetweenGroups > 0) {
      for (let b = 0; b < options.blankRowsBetweenGroups; b++) {
        const blank = ws.addRow(['', '', '', '', '']);
        blank.height = 16;
        for (let c = 1; c <= 5; c++) {
          blank.getCell(c).border = THIN_GRID_BORDER;
        }
      }
    }
  });

  if (options.showGrandTotal && groups.length > 0) {
    const spacer = ws.addRow(['', '', '', '', '']);
    spacer.height = 12;
    for (let c = 1; c <= 5; c++) {
      spacer.getCell(c).border = THIN_GRID_BORDER;
    }

    const summary = computeSummary(groups);
    const totalRow = ws.addRow(['TOTAL KESELURUHAN', '', `${summary.invoiceCount} faktur`, null, null]);
    totalRow.height = 24;

    const formulaRef =
      subtotalRowNumbers.length > 0
        ? subtotalRowNumbers.map((r) => `E${r}`).join('+')
        : '0';

    for (let c = 1; c <= 5; c++) {
      const cell = totalRow.getCell(c);
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF111111' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFEEF6E7' },
      };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF4C8719' } },
        bottom: { style: 'double', color: { argb: 'FF4C8719' } },
        left: THIN_GRID_BORDER.left,
        right: THIN_GRID_BORDER.right,
      };
      cell.alignment = { vertical: 'middle', horizontal: c >= 4 ? 'right' : 'left' };
    }

    totalRow.getCell(5).value = { formula: formulaRef, result: summary.grandTotal };
    totalRow.getCell(5).numFmt = RUPIAH_NUMFMT;
  }

  const outBuffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([outBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, fileName);
}

/**
 * Exports a clean sample source .xlsx template so users can test uploading
 * or fill in their own invoices quickly.
 */
export async function downloadSampleTemplateXlsx(invoices: InvoiceRecord[]): Promise<void> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Daftar Faktur');

  ws.columns = [
    { header: 'Nama Pelanggan', key: 'customer', width: 22 },
    { header: 'Tanggal Faktur', key: 'date', width: 16 },
    { header: 'No. Faktur', key: 'invoiceNo', width: 14 },
    { header: 'Nominal Tagihan', key: 'amount', width: 18 },
  ];

  const header = ws.getRow(1);
  header.font = { name: 'Calibri', size: 11, bold: true };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } };

  for (const inv of invoices) {
    const row = ws.addRow({
      customer: inv.customer,
      date: isoToExcelDate(inv.date),
      invoiceNo: inv.invoiceNo,
      amount: inv.amount,
    });
    row.getCell(2).numFmt = 'dd/mm/yyyy';
    row.getCell(3).numFmt = '@';
    row.getCell(4).numFmt = RUPIAH_NUMFMT;
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, 'template-daftar-faktur.xlsx');
}
