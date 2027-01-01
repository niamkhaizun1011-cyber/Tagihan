import type {
  ExportOptions,
  GroupSortOrder,
  InvoiceRecord,
  ViewMode,
} from '../types/invoice';

export const STORAGE_KEY = 'rekap_faktur_last_session_v1';

export interface SavedSession {
  version: 1;
  savedAt: string; // ISO timestamp
  invoices: InvoiceRecord[];
  sourceLabel: string;
  isUsingSample: boolean;
  startDate: string;
  endDate: string;
  search: string;
  selectedCustomers?: string[];
  excludedInvoiceIds?: string[];
  cartInvoices?: InvoiceRecord[];
  sortOrder: GroupSortOrder;
  viewMode: ViewMode;
  options: ExportOptions;
  tableZoom?: number;
}

export function clampTableZoom(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 100;
  return Math.min(150, Math.max(50, Math.round(value)));
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const VALID_SORT_ORDERS = new Set<GroupSortOrder>(['original', 'alpha', 'amount-desc', 'amount-asc']);
const VALID_VIEW_MODES = new Set<ViewMode>(['grouped', 'flat', 'cart']);
const VALID_BLANK_ROWS = new Set<0 | 1 | 2>([0, 1, 2]);

function isValidInvoice(item: unknown): item is InvoiceRecord {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.customer === 'string' &&
    typeof r.date === 'string' &&
    typeof r.invoiceNo === 'string' &&
    typeof r.amount === 'number' &&
    Number.isFinite(r.amount) &&
    typeof r.orderIndex === 'number' &&
    Number.isFinite(r.orderIndex)
  );
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function saveLastSession(
  data: Omit<SavedSession, 'version' | 'savedAt'>,
  storage: StorageLike | null = getDefaultStorage(),
  nowIso: string = new Date().toISOString()
): { ok: true; savedAt: string } | { ok: false; error: string } {
  if (!storage) {
    return {
      ok: false,
      error: 'Penyimpanan browser tidak tersedia.',
    };
  }

  const payload: SavedSession = {
    version: 1,
    savedAt: nowIso,
    invoices: data.invoices,
    sourceLabel: data.sourceLabel,
    isUsingSample: data.isUsingSample,
    startDate: data.startDate,
    endDate: data.endDate,
    search: data.search,
    selectedCustomers: data.selectedCustomers ?? [],
    excludedInvoiceIds: data.excludedInvoiceIds ?? [],
    cartInvoices: data.cartInvoices ?? [],
    sortOrder: data.sortOrder,
    viewMode: data.viewMode,
    options: data.options,
    tableZoom: clampTableZoom(data.tableZoom),
  };

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return { ok: true, savedAt: nowIso };
  } catch (err) {
    const isQuota =
      err instanceof Error &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    return {
      ok: false,
      error: isQuota
        ? 'Ukuran data terlalu besar untuk disimpan otomatis di browser. Gunakan tombol Unduh Excel untuk menyimpan hasil.'
        : 'Gagal menyimpan proses terakhir di browser.',
    };
  }
}

export function loadLastSession(
  storage: StorageLike | null = getDefaultStorage()
): SavedSession | null {
  if (!storage) return null;

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;

    const p = parsed as Record<string, unknown>;
    if (p.version !== 1 || !Array.isArray(p.invoices)) return null;

    const validInvoices = p.invoices.filter(isValidInvoice);
    if (p.invoices.length > 0 && validInvoices.length === 0) return null;

    const rawOptions = (p.options && typeof p.options === 'object' ? p.options : {}) as Record<string, unknown>;
    const rawBlankRows = rawOptions.blankRowsBetweenGroups;
    const blankRows: 0 | 1 | 2 = VALID_BLANK_ROWS.has(rawBlankRows as 0 | 1 | 2)
      ? (rawBlankRows as 0 | 1 | 2)
      : 1;

    const options: ExportOptions = {
      bannerDate: typeof rawOptions.bannerDate === 'string' ? rawOptions.bannerDate : '2026-12-31',
      showGrandTotal: Boolean(rawOptions.showGrandTotal),
      blankRowsBetweenGroups: blankRows,
      showColumnHeaders: Boolean(rawOptions.showColumnHeaders),
      bannerColor:
        typeof rawOptions.bannerColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawOptions.bannerColor)
          ? rawOptions.bannerColor
          : '#61a824',
      shortInvoiceNo:
        typeof rawOptions.shortInvoiceNo === 'boolean' ? rawOptions.shortInvoiceNo : true,
    };

    const sortOrder: GroupSortOrder = VALID_SORT_ORDERS.has(p.sortOrder as GroupSortOrder)
      ? (p.sortOrder as GroupSortOrder)
      : 'original';

    const viewMode: ViewMode = VALID_VIEW_MODES.has(p.viewMode as ViewMode)
      ? (p.viewMode as ViewMode)
      : 'grouped';

    return {
      version: 1,
      savedAt: typeof p.savedAt === 'string' ? p.savedAt : '',
      invoices: validInvoices,
      sourceLabel: typeof p.sourceLabel === 'string' && p.sourceLabel.trim() ? p.sourceLabel : 'Data tersimpan',
      isUsingSample: Boolean(p.isUsingSample),
      startDate: typeof p.startDate === 'string' ? p.startDate : '',
      endDate: typeof p.endDate === 'string' ? p.endDate : '',
      search: typeof p.search === 'string' ? p.search : '',
      selectedCustomers: Array.isArray(p.selectedCustomers)
        ? p.selectedCustomers.filter((c): c is string => typeof c === 'string')
        : [],
      excludedInvoiceIds: Array.isArray(p.excludedInvoiceIds)
        ? p.excludedInvoiceIds.filter((id): id is string => typeof id === 'string')
        : [],
      cartInvoices: Array.isArray(p.cartInvoices)
        ? p.cartInvoices.filter(isValidInvoice)
        : [],
      sortOrder,
      viewMode,
      options,
      tableZoom: clampTableZoom(p.tableZoom),
    };
  } catch {
    return null;
  }
}

export function clearLastSession(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function formatSavedTimeID(isoTimestamp: string): string {
  if (!isoTimestamp) return '';
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return '';
  const day = String(dt.getDate()).padStart(2, '0');
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const year = dt.getFullYear();
  const hours = String(dt.getHours()).padStart(2, '0');
  const mins = String(dt.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${mins}`;
}
