import type {
  ColumnMapping,
  CustomerGroup,
  ExportOptions,
  FilterParams,
  GroupSortOrder,
  InvoiceRecord,
  SummaryStats,
} from '../types/invoice';

const MONTH_MAP: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, aug: 8, agustus: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oct: 10, oktober: 10, october: 10,
  nov: 11, nop: 11, november: 11,
  des: 12, dec: 12, desember: 12, december: 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isValidYmd(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2150 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

function toIso(year: number, month: number, day: number): string | null {
  if (!isValidYmd(year, month, day)) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Converts Excel serial numbers, JS Date objects, DD/MM/YYYY, DD-MM-YYYY,
 * YYYY-MM-DD, or Indonesian/English named month strings into ISO YYYY-MM-DD.
 */
export function parseFlexibleDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    // Use local-safe rounding if Excel converted with timezone offset
    const y = value.getFullYear();
    const m = value.getMonth() + 1;
    const d = value.getDate();
    return toIso(y, m, d);
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    // Excel serial date (days since 1899-12-30, accounting for 1900 leap bug)
    if (value > 1 && value < 100000) {
      const utcMs = Math.round((value - 25569) * 86400 * 1000);
      const dt = new Date(utcMs);
      return toIso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    }
    return null;
  }

  const raw = String(value).trim().replace(/^[a-zA-Z]+,\s*/, '');
  if (!raw) return null;

  // Pure numeric Excel serial stored as text (e.g. "46356")
  if (/^\d{5}(?:\.\d+)?$/.test(raw)) {
    const serial = Number(raw);
    if (serial > 1 && serial < 100000) {
      const utcMs = Math.round((serial - 25569) * 86400 * 1000);
      const dt = new Date(utcMs);
      return toIso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    }
  }

  // Compact YYYYMMDD (e.g. "20261130")
  const compactMatch = raw.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compactMatch) {
    return toIso(Number(compactMatch[1]), Number(compactMatch[2]), Number(compactMatch[3]));
  }

  // ISO format: YYYY-MM-DD or YYYY/MM/DD (with optional time suffix)
  const isoMatch = raw.match(/^(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})(?:\b|T|\s)/);
  if (isoMatch) {
    return toIso(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // Day-first numeric format (Indonesian standard): DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, DD/MM/YY
  const dmyMatch = raw.match(/^(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{2,4})(?:\s.*)?$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) {
      year += year >= 70 ? 1900 : 2000;
    }
    if (month <= 12) {
      return toIso(year, month, day);
    }
    // Fallback if someone accidentally exported MM/DD/YYYY
    if (day <= 12) {
      return toIso(year, day, month);
    }
    return null;
  }

  // Named month format: "30 Nov 2026" or "30-Agu-2026" or "30 November 2026"
  const namedMatch = raw.match(/^(\d{1,2})[\s\-/.,]+([a-zA-Z]+)[\s\-/.,]+(\d{2,4})/);
  if (namedMatch) {
    const day = Number(namedMatch[1]);
    const monthKey = namedMatch[2].toLowerCase();
    const month = MONTH_MAP[monthKey];
    let year = Number(namedMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    if (month) {
      return toIso(year, month, day);
    }
  }

  return null;
}

/**
 * Parses numbers and Indonesian/US formatted currency strings like
 * "Rp 1.619.748", "1.619.748,00", "200,466.50", "(50.000)".
 */
export function parseRupiahAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.round(value) : null;
  }

  let str = String(value).trim();
  if (!str || str === '-') return null;

  let negative = false;
  if (/^\(.*\)$/.test(str)) {
    negative = true;
    str = str.slice(1, -1).trim();
  } else if (str.startsWith('-')) {
    negative = true;
    str = str.slice(1).trim();
  }

  // Remove currency symbols and spaces
  str = str.replace(/rp\.?|idr|\s+/gi, '');
  if (!str || !/\d/.test(str)) return null;

  const hasDot = str.includes('.');
  const hasComma = str.includes(',');

  let normalized = str;
  if (hasDot && hasComma) {
    const lastDot = str.lastIndexOf('.');
    const lastComma = str.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Indonesian style: 1.619.748,50
      normalized = str.replace(/\./g, '').replace(',', '.');
    } else {
      // US style: 1,619,748.50
      normalized = str.replace(/,/g, '');
    }
  } else if (hasDot) {
    const parts = str.split('.');
    // If multiple dots or trailing 3 digits -> thousands separator
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      normalized = str.replace(/\./g, '');
    }
  } else if (hasComma) {
    const parts = str.split(',');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      normalized = str.replace(/,/g, '');
    } else {
      normalized = str.replace(',', '.');
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  return negative ? -rounded : rounded;
}

export function formatDateID(isoDate: string): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatNumberID(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(Math.round(amount));
  const formatted = String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${formatted}`;
}

export function formatRupiah(amount: number): string {
  return `Rp ${formatNumberID(amount)}`;
}

/**
 * Formats invoice numbers like "SBS-2611-017705" to "017705" when short mode is enabled.
 * Leaves plain numbers or unrecognized formats intact.
 */
export function formatInvoiceNo(invoiceNo: string, shortMode = false): string {
  const clean = invoiceNo.trim();
  if (!shortMode || !clean) return clean;
  const parts = clean.split(/[-/]/);
  if (parts.length >= 2) {
    const tail = parts[parts.length - 1].trim();
    if (/^\d{4,}$/.test(tail)) return tail;
  }
  return clean;
}

const CUSTOMER_KEYWORDS = [
  'pelanggan', 'customer', 'outlet', 'apotek', 'toko', 'relasi', 'nama',
  'debitur', 'client', 'klien', 'mitra', 'pihak', 'buyer', 'vendor',
];
const DATE_KEYWORDS = [
  'tgl faktur', 'tgl. faktur', 'tanggal faktur', 'tgl_faktur', 'tanggal_faktur',
  'tgl.faktur', 'tgl faktur dibuat', 'tanggal faktur dibuat', 'faktur dibuat',
  'invoice date', 'tgl invoice', 'tanggal invoice', 'tgl nota', 'tanggal nota',
  'tanggal', 'tgl', 'date', 'waktu', 'created',
];
const INVOICE_KEYWORDS = [
  'no faktur', 'no. faktur', 'nomor faktur', 'no invoice', 'no. invoice',
  'nomor invoice', 'no.faktur', 'faktur', 'invoice', 'no bukti', 'no. bukti',
  'nota', 'kode', 'ref', 'nomor', 'no.', 'no',
];
const AMOUNT_KEYWORDS = [
  'nominal', 'jumlah', 'total', 'tagihan', 'nilai', 'harga', 'saldo',
  'sisa', 'piutang', 'amount', 'grand total', 'netto', 'dpp', 'rp',
];

function scoreHeaderMatch(cellText: string, keywords: string[]): number {
  const lower = cellText.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!lower) return 0;
  for (let i = 0; i < keywords.length; i++) {
    const kw = keywords[i];
    if (lower === kw) return 100 - i;
  }
  for (let i = 0; i < keywords.length; i++) {
    const kw = keywords[i];
    if (kw.length <= 2) {
      // Short tokens like 'no' or 'rp' must match as whole words
      const wordRe = new RegExp(`(^|\\s|\\.|/)${kw}($|\\s|\\.|/)`, 'i');
      if (wordRe.test(lower)) return 60 - i;
    } else if (lower.includes(kw)) {
      return 70 - i;
    }
  }
  return 0;
}

export function guessColumnMapping(headers: string[]): ColumnMapping {
  const pickBest = (keywords: string[], used: Set<number>, avoid: string[] = []): number => {
    let bestIdx = -1;
    let bestScore = 0;
    headers.forEach((h, idx) => {
      if (used.has(idx)) return;
      const lower = h.toLowerCase();
      if (avoid.some((term) => lower.includes(term))) return;
      const score = scoreHeaderMatch(h, keywords);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    });
    return bestIdx;
  };

  const used = new Set<number>();

  // Always prioritize "Tgl Faktur" and exclude due/shipping/payment/print date columns
  const dateAvoid = [
    'jatuh tempo', 'jth', 'due', 'tempo', 'bayar', 'lunas', 'kirim', 'terima', 'cetak', 'input', 'surat jalan',
  ];
  const dateCol = pickBest(DATE_KEYWORDS, used, dateAvoid);
  const finalDateCol = dateCol >= 0 ? dateCol : pickBest(DATE_KEYWORDS, used);
  if (finalDateCol >= 0) used.add(finalDateCol);

  const invoiceNoCol = pickBest(INVOICE_KEYWORDS, used, ['tanggal', 'tgl', 'urut', 'hp', 'telp']);
  if (invoiceNoCol >= 0) used.add(invoiceNoCol);

  const amountCol = pickBest(AMOUNT_KEYWORDS, used, ['subtotal', 'sub total']);
  const finalAmountCol = amountCol >= 0 ? amountCol : pickBest(AMOUNT_KEYWORDS, used);
  if (finalAmountCol >= 0) used.add(finalAmountCol);

  const customerCol = pickBest(CUSTOMER_KEYWORDS, used);
  if (customerCol >= 0) used.add(customerCol);

  return {
    customerCol,
    dateCol: finalDateCol,
    invoiceNoCol,
    amountCol: finalAmountCol,
  };
}

/**
 * Finds the most likely table header row within the first 25 rows of a sheet.
 * If no clear text header exists (like the user's screenshot starting directly
 * with data), falls back to positional inference from sample rows.
 */
export function detectHeaderAndMapping(rows: unknown[][]): {
  headerRowIndex: number;
  hasHeaders: boolean;
  headers: string[];
  mapping: ColumnMapping;
} {
  const scanLimit = Math.min(rows.length, 25);
  let bestRowIdx = -1;
  let bestScore = 0;

  for (let r = 0; r < scanLimit; r++) {
    const row = rows[r] || [];
    const cells = row.map((c) => String(c ?? '').trim());
    const nonEmpty = cells.filter(Boolean);
    if (nonEmpty.length < 3) continue;

    // Header rows typically don't consist mostly of numbers/dates
    let numericOrDateCount = 0;
    for (const c of row) {
      if (typeof c === 'number' || c instanceof Date || parseFlexibleDate(c)) {
        numericOrDateCount++;
      }
    }
    if (numericOrDateCount >= nonEmpty.length - 1) continue;

    const m = guessColumnMapping(cells);
    const matchedCols = [m.customerCol, m.dateCol, m.invoiceNoCol, m.amountCol].filter((i) => i >= 0).length;
    const score = matchedCols * 25 + nonEmpty.length;
    if (matchedCols >= 2 && score > bestScore) {
      bestScore = score;
      bestRowIdx = r;
    }
  }

  const maxCols = rows.reduce((max, row) => Math.max(max, row ? row.length : 0), 0);

  if (bestRowIdx >= 0) {
    const rawHeaderRow = rows[bestRowIdx] || [];
    const headers = Array.from({ length: maxCols }, (_, i) => {
      const label = String(rawHeaderRow[i] ?? '').trim();
      return label || `Kolom ${columnLetter(i)}`;
    });
    return {
      headerRowIndex: bestRowIdx,
      hasHeaders: true,
      headers,
      mapping: guessColumnMapping(headers),
    };
  }

  // No header row detected — infer columns from data types (e.g. screenshot-like sheets)
  const headers = Array.from({ length: maxCols }, (_, i) => `Kolom ${columnLetter(i)}`);
  let customerCol = -1;
  let dateCol = -1;
  let invoiceNoCol = -1;
  let amountCol = -1;

  for (let c = 0; c < maxCols; c++) {
    let dateHits = 0;
    let amountHits = 0;
    let textHits = 0;
    let codeHits = 0;
    for (let r = 0; r < Math.min(rows.length, 40); r++) {
      const val = rows[r]?.[c];
      if (val === null || val === undefined || String(val).trim() === '') continue;
      if (parseFlexibleDate(val)) {
        dateHits++;
      } else if (/^0\d{3,}$/.test(String(val).trim()) || /^[A-Z]{2,4}[-/]\d+/.test(String(val).trim())) {
        codeHits++;
      } else if (parseRupiahAmount(val) !== null) {
        amountHits++;
      } else if (String(val).trim().length >= 2) {
        textHits++;
      }
    }
    if (dateCol < 0 && dateHits >= 2) dateCol = c;
    else if (customerCol < 0 && textHits >= 2) customerCol = c;
    else if (invoiceNoCol < 0 && codeHits >= 1) invoiceNoCol = c;
    else if (amountCol < 0 && amountHits >= 2) amountCol = c;
  }

  return {
    headerRowIndex: -1,
    hasHeaders: false,
    headers,
    mapping: { customerCol, dateCol, invoiceNoCol, amountCol },
  };
}

export function columnLetter(index: number): string {
  let result = '';
  let n = index;
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

const TOTAL_ROW_RE = /^(?:grand\s*total|sub\s*[-–]?\s*total)\b|^(?:total|jumlah)(?:\s+(?:keseluruhan|akhir|semua|harian|bulanan|nota|faktur|tagihan))?\s*[:>=\-–]*$/i;

function isSummaryRow(row: unknown[]): boolean {
  return row.some((cell) => {
    const text = String(cell ?? '').trim();
    if (!text) return false;
    // Match "SUB TOTAL >>>>>", "GRAND TOTAL", "SUBTOTAL", "TOTAL", etc. in ANY column
    return TOTAL_ROW_RE.test(text);
  });
}

export function extractInvoicesFromRows(
  rows: unknown[][],
  headerRowIndex: number,
  mapping: ColumnMapping,
  options: { forwardFillCustomer?: boolean; forwardFillDate?: boolean } = {}
): InvoiceRecord[] {
  const { forwardFillCustomer = true, forwardFillDate = true } = options;
  if (mapping.customerCol < 0 || mapping.dateCol < 0 || mapping.amountCol < 0) {
    return [];
  }

  const results: InvoiceRecord[] = [];
  let lastCustomer = '';
  let lastDate = '';
  const startRow = headerRowIndex >= 0 ? headerRowIndex + 1 : 0;

  for (let r = startRow; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.every((c) => c === null || c === undefined || String(c).trim() === '')) {
      continue;
    }

    // Skip SUB TOTAL >>>>> / TOTAL rows even when the label sits in Nomor Faktur or another column
    if (isSummaryRow(row)) {
      continue;
    }

    const rawCustomer = String(row[mapping.customerCol] ?? '').trim();
    const rawDateCell = row[mapping.dateCol];
    const parsedDate = parseFlexibleDate(rawDateCell);
    if (parsedDate) {
      lastDate = parsedDate;
    }
    const isDateBlank = rawDateCell === null || rawDateCell === undefined || String(rawDateCell).trim() === '';
    const dateIso = parsedDate ?? (forwardFillDate && isDateBlank ? lastDate : null);

    const amount = parseRupiahAmount(row[mapping.amountCol]);
    const rawInvNo = mapping.invoiceNoCol >= 0 ? String(row[mapping.invoiceNoCol] ?? '').trim() : '';

    // Skip subtotal-only or banner rows without a valid date or amount
    if (!dateIso || amount === null) {
      if (rawCustomer && !TOTAL_ROW_RE.test(rawCustomer) && !parseFlexibleDate(rawCustomer)) {
        // Could be a section header containing a customer name on its own row
        if (forwardFillCustomer && !rawInvNo) {
          lastCustomer = rawCustomer;
        }
      }
      continue;
    }

    if (rawCustomer) {
      lastCustomer = rawCustomer;
    }

    const customer = rawCustomer || (forwardFillCustomer ? lastCustomer : '');
    if (!customer || TOTAL_ROW_RE.test(customer)) continue;

    results.push({
      id: `imp-${r}-${results.length}`,
      customer,
      date: dateIso,
      invoiceNo: rawInvNo || '-',
      amount,
      orderIndex: results.length,
    });
  }

  return results;
}

function matchesSearchQuery(inv: InvoiceRecord, rawQuery: string): boolean {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) return true;
  const hay = `${inv.customer} ${inv.invoiceNo} ${formatDateID(inv.date)}`.toLowerCase();

  // Support pasting multiple invoice numbers or apotek names separated by comma, semicolon, or newline
  if (/[,;\n]/.test(trimmed)) {
    const tokens = trimmed
      .split(/[,;\n]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (tokens.length === 0) return true;
    return tokens.some((tok) => hay.includes(tok));
  }

  return hay.includes(trimmed);
}

export function filterInvoices(invoices: InvoiceRecord[], params: FilterParams): InvoiceRecord[] {
  const hasCustomerFilter =
    Array.isArray(params.selectedCustomers) && params.selectedCustomers.length > 0;
  const customerSet = hasCustomerFilter
    ? new Set(params.selectedCustomers!.map((c) => c.trim().toUpperCase()))
    : null;
  const excludedSet =
    Array.isArray(params.excludedInvoiceIds) && params.excludedInvoiceIds.length > 0
      ? new Set(params.excludedInvoiceIds)
      : null;

  return invoices.filter((inv) => {
    if (params.startDate && inv.date < params.startDate) return false;
    if (params.endDate && inv.date > params.endDate) return false;
    if (customerSet && !customerSet.has(inv.customer.trim().toUpperCase())) return false;
    if (excludedSet && excludedSet.has(inv.id)) return false;
    if (!matchesSearchQuery(inv, params.search)) return false;
    return true;
  });
}

export interface CustomerOption {
  customer: string;
  key: string;
  count: number;
  total: number;
}

export function getCustomerOptions(invoices: InvoiceRecord[]): CustomerOption[] {
  const map = new Map<string, CustomerOption>();
  for (const inv of invoices) {
    const key = inv.customer.trim().toUpperCase();
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      existing.total += inv.amount;
    } else {
      map.set(key, {
        customer: inv.customer.trim(),
        key,
        count: 1,
        total: inv.amount,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.customer.localeCompare(b.customer, 'id'));
}

export function groupInvoicesByCustomer(
  invoices: InvoiceRecord[],
  sortOrder: GroupSortOrder = 'original'
): CustomerGroup[] {
  const map = new Map<string, { customer: string; firstOrder: number; invoices: InvoiceRecord[]; subtotal: number }>();

  for (const inv of invoices) {
    const key = inv.customer.trim().toUpperCase();
    const existing = map.get(key);
    if (existing) {
      existing.invoices.push(inv);
      existing.subtotal += inv.amount;
      if (inv.orderIndex < existing.firstOrder) {
        existing.firstOrder = inv.orderIndex;
      }
    } else {
      map.set(key, {
        customer: inv.customer.trim(),
        firstOrder: inv.orderIndex,
        invoices: [inv],
        subtotal: inv.amount,
      });
    }
  }

  const groups = Array.from(map.values()).map((g) => ({
    customer: g.customer,
    firstOrder: g.firstOrder,
    invoices: [...g.invoices].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.orderIndex - b.orderIndex;
    }),
    subtotal: g.subtotal,
  }));

  groups.sort((a, b) => {
    switch (sortOrder) {
      case 'alpha':
        return a.customer.localeCompare(b.customer, 'id');
      case 'amount-desc':
        return b.subtotal - a.subtotal;
      case 'amount-asc':
        return a.subtotal - b.subtotal;
      case 'original':
      default:
        return a.firstOrder - b.firstOrder;
    }
  });

  return groups.map(({ customer, invoices: invs, subtotal }) => ({
    customer,
    invoices: invs,
    subtotal,
  }));
}

export function computeSummary(groups: CustomerGroup[]): SummaryStats {
  let invoiceCount = 0;
  let grandTotal = 0;
  for (const g of groups) {
    invoiceCount += g.invoices.length;
    grandTotal += g.subtotal;
  }
  return {
    customerCount: groups.length,
    invoiceCount,
    grandTotal,
  };
}

function getCartDedupKey(inv: InvoiceRecord): string {
  return `${inv.customer.trim().toUpperCase()}|${inv.date}|${inv.invoiceNo.trim().toUpperCase()}|${inv.amount}`;
}

export function mergeInvoicesIntoCart(
  existing: InvoiceRecord[],
  incoming: InvoiceRecord[]
): { nextCart: InvoiceRecord[]; addedCount: number; skippedCount: number } {
  const seenIds = new Set(existing.map((i) => i.id));
  const seenKeys = new Set(existing.map(getCartDedupKey));
  const nextCart = [...existing];
  let maxOrder = existing.reduce((max, i) => Math.max(max, i.orderIndex), -1);
  let addedCount = 0;
  let skippedCount = 0;

  for (const inv of incoming) {
    const key = getCartDedupKey(inv);
    if (seenIds.has(inv.id) || seenKeys.has(key)) {
      skippedCount += 1;
      continue;
    }
    maxOrder += 1;
    nextCart.push({ ...inv, orderIndex: maxOrder });
    seenIds.add(inv.id);
    seenKeys.add(key);
    addedCount += 1;
  }

  return { nextCart, addedCount, skippedCount };
}

export function removeInvoiceFromCart(cart: InvoiceRecord[], id: string): InvoiceRecord[] {
  return cart.filter((inv) => inv.id !== id);
}

export function removeCustomerFromCart(cart: InvoiceRecord[], customerKey: string): InvoiceRecord[] {
  const target = customerKey.trim().toUpperCase();
  return cart.filter((inv) => inv.customer.trim().toUpperCase() !== target);
}

export function getDateBounds(invoices: InvoiceRecord[]): { minDate: string; maxDate: string } {
  if (invoices.length === 0) return { minDate: '', maxDate: '' };
  let minDate = invoices[0].date;
  let maxDate = invoices[0].date;
  for (const inv of invoices) {
    if (inv.date < minDate) minDate = inv.date;
    if (inv.date > maxDate) maxDate = inv.date;
  }
  return { minDate, maxDate };
}

/**
 * Generates tab-separated text so users can paste directly into Excel or WhatsApp/Docs.
 */
export function buildClipboardTsv(groups: CustomerGroup[], options: ExportOptions): string {
  const lines: string[] = [];
  if (options.bannerDate) {
    lines.push([formatDateID(options.bannerDate), '', '', '', ''].join('\t'));
  }
  lines.push('');

  if (options.showColumnHeaders) {
    lines.push(['Pelanggan', 'Tanggal', 'No. Faktur', 'Nominal', 'Subtotal'].join('\t'));
  }

  groups.forEach((group, gIdx) => {
    group.invoices.forEach((inv, iIdx) => {
      const isFirst = iIdx === 0;
      const isLast = iIdx === group.invoices.length - 1;
      lines.push([
        isFirst ? group.customer : '',
        formatDateID(inv.date),
        formatInvoiceNo(inv.invoiceNo, options.shortInvoiceNo),
        formatRupiah(inv.amount),
        isLast ? formatRupiah(group.subtotal) : '',
      ].join('\t'));
    });

    if (gIdx < groups.length - 1) {
      for (let b = 0; b < options.blankRowsBetweenGroups; b++) {
        lines.push('');
      }
    }
  });

  if (options.showGrandTotal && groups.length > 0) {
    const summary = computeSummary(groups);
    lines.push('');
    lines.push(['TOTAL', '', `${summary.invoiceCount} faktur`, '', formatRupiah(summary.grandTotal)].join('\t'));
  }

  return lines.join('\n');
}
