export interface InvoiceRecord {
  id: string;
  customer: string;
  date: string; // ISO YYYY-MM-DD
  invoiceNo: string;
  amount: number;
  orderIndex: number;
}

export interface CustomerGroup {
  customer: string;
  invoices: InvoiceRecord[];
  subtotal: number;
}

export interface ColumnMapping {
  customerCol: number;
  dateCol: number;
  invoiceNoCol: number;
  amountCol: number;
}

export interface SheetRawData {
  name: string;
  rows: unknown[][];
}

export interface ParsedWorkbook {
  fileName: string;
  sheets: SheetRawData[];
}

export type GroupSortOrder = 'original' | 'alpha' | 'amount-desc' | 'amount-asc';

export type ViewMode = 'grouped' | 'flat' | 'cart';

export interface ExportOptions {
  bannerDate: string; // ISO YYYY-MM-DD (shown in green top bar)
  showGrandTotal: boolean;
  blankRowsBetweenGroups: 0 | 1 | 2;
  showColumnHeaders: boolean;
  bannerColor: string; // Hex without '#' or with '#', e.g. '#61a824'
  shortInvoiceNo?: boolean; // Show trailing invoice sequence (e.g. SBS-2611-017705 -> 017705)
}

export interface FilterParams {
  startDate: string; // ISO YYYY-MM-DD or ''
  endDate: string; // ISO YYYY-MM-DD or ''
  search: string;
  selectedCustomers?: string[]; // uppercase customer keys; empty/undefined = all
  excludedInvoiceIds?: string[]; // invoice IDs explicitly unchecked
}

export interface SummaryStats {
  customerCount: number;
  invoiceCount: number;
  grandTotal: number;
}
