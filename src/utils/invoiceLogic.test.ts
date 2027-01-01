import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseFlexibleDate,
  parseRupiahAmount,
  formatDateID,
  formatRupiah,
  detectHeaderAndMapping,
  extractInvoicesFromRows,
  filterInvoices,
  getCustomerOptions,
  groupInvoicesByCustomer,
  computeSummary,
  buildClipboardTsv,
  mergeInvoicesIntoCart,
  removeInvoiceFromCart,
  removeCustomerFromCart,
} from './invoiceLogic';
import { SAMPLE_INVOICES, DEFAULT_FILTER_START, DEFAULT_FILTER_END } from '../data/sampleInvoices';

test('default filtered sample invoices match attached screenshot exactly', () => {
  const filtered = filterInvoices(SAMPLE_INVOICES, {
    startDate: DEFAULT_FILTER_START,
    endDate: DEFAULT_FILTER_END,
    search: '',
  });
  const groups = groupInvoicesByCustomer(filtered, 'original');
  const summary = computeSummary(groups);

  assert.equal(summary.customerCount, 6);
  assert.equal(summary.invoiceCount, 17);
  assert.equal(summary.grandTotal, 17058546);

  const byName = Object.fromEntries(groups.map((g) => [g.customer, g.subtotal]));
  assert.equal(byName['BOGO RAYA'], 3614361);
  assert.equal(byName['JATI RAYA'], 391684);
  assert.equal(byName['JAPAH RAYA'], 1993348);
  assert.equal(byName['RAYA AP'], 3525103);
  assert.equal(byName['SURYA MEDIKA'], 4395915);
  assert.equal(byName['SARAS AP'], 3138135);
});

test('parseFlexibleDate handles Indonesian, ISO, named month, and Excel serial dates', () => {
  assert.equal(parseFlexibleDate('30/11/2026'), '2026-11-30');
  assert.equal(parseFlexibleDate('5-12-2026'), '2026-12-05');
  assert.equal(parseFlexibleDate('2026-11-30'), '2026-11-30');
  assert.equal(parseFlexibleDate('30 Agu 2026'), '2026-08-30');
  assert.equal(parseFlexibleDate('31 Desember 2026'), '2026-12-31');
  // Excel serial date for 2026-11-30 is 46356
  assert.equal(parseFlexibleDate(46356), '2026-11-30');
  assert.equal(parseFlexibleDate('invalid-date'), null);
});

test('parseRupiahAmount handles Indonesian and US formats cleanly', () => {
  assert.equal(parseRupiahAmount(200466), 200466);
  assert.equal(parseRupiahAmount('Rp 1.619.748'), 1619748);
  assert.equal(parseRupiahAmount('Rp 1.619.748,00'), 1619748);
  assert.equal(parseRupiahAmount('437,899.00'), 437899);
  assert.equal(parseRupiahAmount('(50.000)'), -50000);
  assert.equal(parseRupiahAmount('-'), null);
});

test('formatDateID and formatRupiah render Indonesian formats', () => {
  assert.equal(formatDateID('2026-12-31'), '31/12/2026');
  assert.equal(formatRupiah(3614361), 'Rp 3.614.361');
});

test('detectHeaderAndMapping finds headers after title rows', () => {
  const rows: unknown[][] = [
    ['DAFTAR TAGIHAN FAKTUR NOVEMBER 2026'],
    [],
    ['Nama Pelanggan', 'Tgl Faktur', 'No. Faktur', 'Total Tagihan'],
    ['BOGO RAYA', '30/11/2026', '017705', 'Rp 200.466'],
    ['', '30/11/2026', '017707', 'Rp 437.899'],
  ];

  const detected = detectHeaderAndMapping(rows);
  assert.equal(detected.headerRowIndex, 2);
  assert.equal(detected.hasHeaders, true);
  assert.equal(detected.mapping.customerCol, 0);
  assert.equal(detected.mapping.dateCol, 1);
  assert.equal(detected.mapping.invoiceNoCol, 2);
  assert.equal(detected.mapping.amountCol, 3);
});

test('extractInvoicesFromRows forward-fills blank customer names and skips total rows', () => {
  const rows: unknown[][] = [
    ['Pelanggan', 'Tanggal', 'No Faktur', 'Nominal'],
    ['BOGO RAYA', '30/11/2026', '017705', 'Rp 200.466'],
    ['', '30/11/2026', '017707', 437899],
    [],
    ['JATI RAYA', '30/11/2026', '018533', 391684],
    ['TOTAL', '', '', 1030049],
  ];

  const extracted = extractInvoicesFromRows(rows, 0, {
    customerCol: 0,
    dateCol: 1,
    invoiceNoCol: 2,
    amountCol: 3,
  });

  assert.equal(extracted.length, 3);
  assert.equal(extracted[1].customer, 'BOGO RAYA');
  assert.equal(extracted[1].amount, 437899);
  assert.equal(extracted[2].customer, 'JATI RAYA');
});

test('extractInvoicesFromRows handles screenshot-style sheet without header row', () => {
  const rows: unknown[][] = [
    ['31/12/2026', '', '', '', ''],
    [],
    ['BOGO RAYA', '30/11/2026', '017705', 'Rp 200.466', ''],
    ['', '30/11/2026', '017707', 'Rp 437.899', 'Rp 638.365'],
    ['JATI RAYA', '30/11/2026', '018533', 'Rp 391.684', 'Rp 391.684'],
  ];

  const detected = detectHeaderAndMapping(rows);
  assert.equal(detected.headerRowIndex, -1);
  assert.equal(detected.mapping.customerCol, 0);
  assert.equal(detected.mapping.dateCol, 1);
  assert.equal(detected.mapping.invoiceNoCol, 2);
  assert.equal(detected.mapping.amountCol, 3);

  const extracted = extractInvoicesFromRows(rows, detected.headerRowIndex, detected.mapping);
  assert.equal(extracted.length, 3);
  assert.equal(extracted[0].invoiceNo, '017705');
  assert.equal(extracted[1].customer, 'BOGO RAYA');
});

test('filterInvoices filters by date range and search query', () => {
  const allRange = filterInvoices(SAMPLE_INVOICES, {
    startDate: '2026-11-26',
    endDate: '2026-12-05',
    search: '',
  });
  assert.equal(allRange.length, SAMPLE_INVOICES.length);

  const rayaOnly = filterInvoices(SAMPLE_INVOICES, {
    startDate: '2026-11-30',
    endDate: '2026-11-30',
    search: 'raya',
  });
  const groups = groupInvoicesByCustomer(rayaOnly, 'original');
  assert.equal(groups.length, 4);
  assert.deepEqual(
    groups.map((g) => g.customer),
    ['BOGO RAYA', 'JATI RAYA', 'JAPAH RAYA', 'RAYA AP']
  );
});

test('buildClipboardTsv matches grouped first-row-name and last-row-subtotal layout', () => {
  const filtered = filterInvoices(SAMPLE_INVOICES, {
    startDate: '2026-11-30',
    endDate: '2026-11-30',
    search: 'JAPAH',
  });
  const groups = groupInvoicesByCustomer(filtered, 'original');
  const tsv = buildClipboardTsv(groups, {
    bannerDate: '2026-12-31',
    showGrandTotal: false,
    blankRowsBetweenGroups: 1,
    showColumnHeaders: false,
    bannerColor: '#61a824',
  });

  const lines = tsv.split('\n');
  assert.equal(lines[0], '31/12/2026\t\t\t\t');
  assert.equal(lines[1], '');
  assert.equal(lines[2], 'JAPAH RAYA\t30/11/2026\t017886\tRp 1.388.990\t');
  assert.equal(lines[3], '\t30/11/2026\t018531\tRp 604.358\tRp 1.993.348');
});

test('detectHeaderAndMapping always picks Tgl Faktur over other date columns', () => {
  const rows: unknown[][] = [
    ['Tanggal', 'Tgl Jatuh Tempo', 'Tgl Kirim', 'Tgl Faktur', 'Nama Pelanggan', 'No Faktur', 'Nominal'],
    ['01/12/2026', '31/12/2026', '02/12/2026', '30/11/2026', 'BOGO RAYA', '017705', 'Rp 200.466'],
    ['01/12/2026', '31/12/2026', '02/12/2026', '30/11/2026', 'JATI RAYA', '018533', 'Rp 391.684'],
  ];

  const detected = detectHeaderAndMapping(rows);
  assert.equal(detected.mapping.dateCol, 3);
  assert.equal(detected.mapping.customerCol, 4);
  assert.equal(detected.mapping.invoiceNoCol, 5);
  assert.equal(detected.mapping.amountCol, 6);
});

test('parseFlexibleDate supports compact YYYYMMDD, string serials, day prefixes, and 2-digit years', () => {
  assert.equal(parseFlexibleDate('20261130'), '2026-11-30');
  assert.equal(parseFlexibleDate('46356'), '2026-11-30');
  assert.equal(parseFlexibleDate('Senin, 30 Nov 2026'), '2026-11-30');
  assert.equal(parseFlexibleDate('30 / 11 / 26'), '2026-11-30');
});

test('extractInvoicesFromRows forward-fills blank merged Tgl Faktur cells', () => {
  const rows: unknown[][] = [
    ['Pelanggan', 'Tgl Faktur', 'No. Faktur', 'Nominal'],
    ['BOGO RAYA', '30/11/2026', '017705', 'Rp 200.466'],
    ['', '', '017707', 'Rp 437.899'],
    ['JATI RAYA', '', '018533', 'Rp 391.684'],
  ];

  const extracted = extractInvoicesFromRows(rows, 0, {
    customerCol: 0,
    dateCol: 1,
    invoiceNoCol: 2,
    amountCol: 3,
  });

  assert.equal(extracted.length, 3);
  assert.equal(extracted[0].date, '2026-11-30');
  assert.equal(extracted[1].date, '2026-11-30');
  assert.equal(extracted[2].date, '2026-11-30');
});

test('parses exact Laporan Nota Outstanding screenshot layout without double-counting SUB TOTAL >>>>> rows', () => {
  const rows: unknown[][] = [
    ['', 'Laporan Nota Outstanding Berdasarkan Tanggal Jatuh Tempo Bulan : Desember 2026'],
    ['', 'Rayon : KDS.02   s/d KDS.02'],
    ['', 'Hingga : 11/01/2027 Dicetak : 26/12/2026 09:16 oleh KHILDA'],
    [],
    ['', 'No.', 'Tgl JTH', 'Nomor Faktur', 'Tgl Faktur', 'Customer', 'Kota', 'Jumlah', 'Nama Sales', 'Tanda Scan'],
    ['', 1, '27/12/2026', 'SBS-2612-015482', '24/12/2026', 'BIMA SEHAT AP', 'BLORA', '831.031', 'KHAIZUN NIAM', 'C-3 Hari'],
    ['', '', '', 'SUB TOTAL >>>>>', '', '', '', '831.031', '', ''],
    ['', 2, '26/12/2026', 'SBS-2611-015726', '26/11/2026', 'BOGO RAYA AP', 'BLORA', '767.100', 'KHAIZUN NIAM', '***********'],
    ['', 5, '30/12/2026', 'SBS-2611-017705', '30/11/2026', 'BOGO RAYA AP', 'BLORA', '200.466', 'KHAIZUN NIAM', '****'],
    ['', 6, '30/12/2026', 'SBS-2611-017707', '30/11/2026', 'BOGO RAYA AP', 'BLORA', '437.899', 'KHAIZUN NIAM', '****'],
    ['', 7, '30/12/2026', 'SBS-2611-017721', '30/11/2026', 'BOGO RAYA AP', 'BLORA', '926.487', 'KHAIZUN NIAM', '****'],
    ['', 8, '30/12/2026', 'SBS-2611-017724', '30/11/2026', 'BOGO RAYA AP', 'BLORA', '1.619.748', 'KHAIZUN NIAM', '****'],
    ['', 9, '30/12/2026', 'SBS-2611-018535', '30/11/2026', 'BOGO RAYA AP', 'BLORA', '429.761', 'KHAIZUN NIAM', '****'],
    ['', '', '', 'SUB TOTAL >>>>>', '', '', '', '4.381.461', '', ''],
    ['', 10, '31/12/2026', 'SBS-2612-019001', '30/11/2026', 'TOTAL MEDIKA', 'BLORA', '500.000', 'KHAIZUN NIAM', '****'],
  ];

  const detected = detectHeaderAndMapping(rows);
  assert.equal(detected.headerRowIndex, 4);
  assert.equal(detected.mapping.dateCol, 4); // Tgl Faktur (NOT Tgl JTH!)
  assert.equal(detected.mapping.invoiceNoCol, 3); // Nomor Faktur
  assert.equal(detected.mapping.customerCol, 5); // Customer
  assert.equal(detected.mapping.amountCol, 7); // Jumlah

  const extracted = extractInvoicesFromRows(rows, detected.headerRowIndex, detected.mapping);
  assert.equal(extracted.length, 8);
  assert.equal(extracted.some((r) => r.customer === 'TOTAL MEDIKA'), true);

  const nov30 = filterInvoices(extracted, { startDate: '2026-11-30', endDate: '2026-11-30', search: '' });
  const groups = groupInvoicesByCustomer(nov30, 'original');
  assert.equal(groups.length, 2);
  assert.equal(groups[0].customer, 'BOGO RAYA AP');
  assert.equal(groups[0].subtotal, 3614361);
  assert.equal(groups[1].customer, 'TOTAL MEDIKA');
  assert.equal(groups[1].subtotal, 500000);
});

test('filterInvoices supports selecting multiple apotek by date range', () => {
  const result = filterInvoices(SAMPLE_INVOICES, {
    startDate: '2026-11-30',
    endDate: '2026-11-30',
    search: '',
    selectedCustomers: ['bogo raya', 'SARAS AP'],
  });
  const groups = groupInvoicesByCustomer(result, 'original');
  const summary = computeSummary(groups);

  assert.equal(summary.customerCount, 2);
  assert.equal(summary.invoiceCount, 7);
  assert.equal(summary.grandTotal, 3614361 + 3138135);
  assert.deepEqual(
    groups.map((g) => g.customer),
    ['BOGO RAYA', 'SARAS AP']
  );

  // Explicit empty-selection sentinel returns zero rows
  const none = filterInvoices(SAMPLE_INVOICES, {
    startDate: '2026-11-30',
    endDate: '2026-11-30',
    search: '',
    selectedCustomers: ['__NONE__'],
  });
  assert.equal(none.length, 0);
});

test('filterInvoices excludes unchecked invoice IDs accurately', () => {
  const nov30 = filterInvoices(SAMPLE_INVOICES, {
    startDate: '2026-11-30',
    endDate: '2026-11-30',
    search: '',
  });
  const dropped = nov30.filter((inv) => inv.invoiceNo === '017705' || inv.invoiceNo === '018533');
  assert.equal(dropped.length, 2);

  const afterExclude = filterInvoices(SAMPLE_INVOICES, {
    startDate: '2026-11-30',
    endDate: '2026-11-30',
    search: '',
    excludedInvoiceIds: dropped.map((d) => d.id),
  });
  const groups = groupInvoicesByCustomer(afterExclude, 'original');
  const summary = computeSummary(groups);

  assert.equal(summary.invoiceCount, 15);
  assert.equal(summary.customerCount, 5); // JATI RAYA only had 018533
  assert.equal(summary.grandTotal, 17058546 - (200466 + 391684));
});

test('filterInvoices supports multi-token comma/semicolon/newline search', () => {
  const byComma = filterInvoices(SAMPLE_INVOICES, {
    startDate: '2026-11-30',
    endDate: '2026-11-30',
    search: '017705, 018531; 018427',
  });
  assert.deepEqual(
    byComma.map((i) => i.invoiceNo),
    ['017705', '018531', '018427']
  );

  const byNewline = filterInvoices(SAMPLE_INVOICES, {
    startDate: '2026-11-30',
    endDate: '2026-11-30',
    search: '017705\n018533',
  });
  assert.deepEqual(
    byNewline.map((i) => i.invoiceNo),
    ['017705', '018533']
  );
});

test('getCustomerOptions computes sorted pharmacy counts and subtotals inside active date range', () => {
  const nov30 = filterInvoices(SAMPLE_INVOICES, {
    startDate: '2026-11-30',
    endDate: '2026-11-30',
    search: '',
  });
  const options = getCustomerOptions(nov30);
  assert.equal(options.length, 6);
  assert.deepEqual(
    options.map((o) => o.customer),
    ['BOGO RAYA', 'JAPAH RAYA', 'JATI RAYA', 'RAYA AP', 'SARAS AP', 'SURYA MEDIKA']
  );
  assert.equal(options[0].count, 5);
  assert.equal(options[0].total, 3614361);
  assert.equal(options[2].count, 1);
  assert.equal(options[2].total, 391684);
});

test('mergeInvoicesIntoCart combines multiple batches and skips duplicates', () => {
  const bogoBatch = SAMPLE_INVOICES.filter((i) => i.customer === 'BOGO RAYA' && i.date === '2026-11-30');
  const japahBatch = SAMPLE_INVOICES.filter((i) => i.customer === 'JAPAH RAYA' && i.date === '2026-11-30');

  const first = mergeInvoicesIntoCart([], bogoBatch);
  assert.equal(first.addedCount, 5);
  assert.equal(first.skippedCount, 0);
  assert.equal(first.nextCart.length, 5);

  // Adding overlapping batch + duplicate record with different ID should skip duplicates
  const duplicateCopy = { ...bogoBatch[0], id: 'reimported-id-1' };
  const second = mergeInvoicesIntoCart(first.nextCart, [...japahBatch, duplicateCopy]);
  assert.equal(second.addedCount, 2);
  assert.equal(second.skippedCount, 1);
  assert.equal(second.nextCart.length, 7);

  const afterRemoveInv = removeInvoiceFromCart(second.nextCart, bogoBatch[0].id);
  assert.equal(afterRemoveInv.length, 6);

  const afterRemoveCustomer = removeCustomerFromCart(afterRemoveInv, 'bogo raya');
  assert.equal(afterRemoveCustomer.length, 2);
  assert.equal(afterRemoveCustomer.every((i) => i.customer === 'JAPAH RAYA'), true);
});




