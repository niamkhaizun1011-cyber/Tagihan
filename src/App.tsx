import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  ListChecks,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  ShoppingCart,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_BANNER_DATE,
  DEFAULT_FILTER_END,
  DEFAULT_FILTER_START,
  SAMPLE_INVOICES,
} from './data/sampleInvoices';
import type {
  ExportOptions,
  GroupSortOrder,
  InvoiceRecord,
  ParsedWorkbook,
  ViewMode,
} from './types/invoice';
import {
  buildClipboardTsv,
  computeSummary,
  filterInvoices,
  formatDateID,
  formatRupiah,
  getCustomerOptions,
  getDateBounds,
  groupInvoicesByCustomer,
  mergeInvoicesIntoCart,
  removeCustomerFromCart,
  removeInvoiceFromCart,
} from './utils/invoiceLogic';
import {
  downloadSampleTemplateXlsx,
  exportGroupedExcel,
  readExcelFile,
} from './utils/excelIO';
import {
  clearLastSession,
  formatSavedTimeID,
  loadLastSession,
  saveLastSession,
} from './utils/sessionStorage';
import { SpreadsheetPreview } from './components/SpreadsheetPreview';
import { FlatTableView } from './components/FlatTableView';
import { ImportMappingModal } from './components/ImportMappingModal';
import { AddInvoiceModal } from './components/AddInvoiceModal';
import { SelectInvoicesModal } from './components/SelectInvoicesModal';
import { TableZoomControls } from './components/TableZoomControls';

const BANNER_SWATCHES = [
  { hex: '#61a824', label: 'Hijau Excel' },
  { hex: '#4d7c0f', label: 'Hijau Tua' },
  { hex: '#0284c7', label: 'Biru' },
  { hex: '#d97706', label: 'Kuning Tua' },
];

export default function App() {
  const initialSessionRef = useRef(loadLastSession());
  const restored = initialSessionRef.current;

  const [invoices, setInvoices] = useState<InvoiceRecord[]>(
    () => restored?.invoices ?? SAMPLE_INVOICES
  );
  const [sourceLabel, setSourceLabel] = useState<string>(
    () => restored?.sourceLabel ?? 'Data contoh referensi'
  );
  const [isUsingSample, setIsUsingSample] = useState<boolean>(
    () => restored?.isUsingSample ?? true
  );

  const [startDate, setStartDate] = useState<string>(
    () => restored?.startDate ?? DEFAULT_FILTER_START
  );
  const [endDate, setEndDate] = useState<string>(
    () => restored?.endDate ?? DEFAULT_FILTER_END
  );
  const [search, setSearch] = useState<string>(() => restored?.search ?? '');
  const [selectedCustomers, setSelectedCustomers] = useState<string[]>(
    () => restored?.selectedCustomers ?? []
  );
  const [excludedInvoiceIds, setExcludedInvoiceIds] = useState<string[]>(
    () => restored?.excludedInvoiceIds ?? []
  );
  const [cartInvoices, setCartInvoices] = useState<InvoiceRecord[]>(
    () => restored?.cartInvoices ?? []
  );
  const [customerSearch, setCustomerSearch] = useState<string>('');
  const [selectInvoicesOpen, setSelectInvoicesOpen] = useState<boolean>(false);
  const [sortOrder, setSortOrder] = useState<GroupSortOrder>(
    () => restored?.sortOrder ?? 'original'
  );
  const [viewMode, setViewMode] = useState<ViewMode>(
    () => restored?.viewMode ?? 'grouped'
  );
  const [tableZoom, setTableZoom] = useState<number>(
    () => restored?.tableZoom ?? 100
  );

  const [options, setOptions] = useState<ExportOptions>(
    () =>
      restored?.options ?? {
        bannerDate: DEFAULT_BANNER_DATE,
        showGrandTotal: false,
        blankRowsBetweenGroups: 1,
        showColumnHeaders: false,
        bannerColor: '#61a824',
        shortInvoiceNo: true,
      }
  );
  const [lastSavedAt, setLastSavedAt] = useState<string>(() => restored?.savedAt ?? '');

  const [pendingWorkbook, setPendingWorkbook] = useState<ParsedWorkbook | null>(null);
  const [fileError, setFileError] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [copiedState, setCopiedState] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [notice, setNotice] = useState<string>('');

  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? '' : prev));
    }, 3200);
  }, []);

  // Auto-save working session whenever data, filters, or format options change
  const hasMountedRef = useRef(false);
  const skipNextAutoSaveRef = useRef(false);
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      const result = saveLastSession({
        invoices,
        sourceLabel,
        isUsingSample,
        startDate,
        endDate,
        search,
        selectedCustomers,
        excludedInvoiceIds,
        cartInvoices,
        sortOrder,
        viewMode,
        options,
        tableZoom,
      });
      if (result.ok) {
        setLastSavedAt(result.savedAt);
      } else {
        setFileError(result.error);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    invoices,
    sourceLabel,
    isUsingSample,
    startDate,
    endDate,
    search,
    selectedCustomers,
    excludedInvoiceIds,
    cartInvoices,
    sortOrder,
    viewMode,
    options,
    tableZoom,
  ]);

  const handleSaveSessionNow = () => {
    const result = saveLastSession({
      invoices,
      sourceLabel,
      isUsingSample,
      startDate,
      endDate,
      search,
      selectedCustomers,
      excludedInvoiceIds,
      cartInvoices,
      sortOrder,
      viewMode,
      options,
      tableZoom,
    });
    if (result.ok) {
      setLastSavedAt(result.savedAt);
      setFileError('');
      showNotice('Proses terakhir berhasil disimpan.');
    } else {
      setFileError(result.error);
    }
  };

  const dateBounds = useMemo(() => getDateBounds(invoices), [invoices]);

  const existingCustomers = useMemo(() => {
    const unique = new Set(invoices.map((i) => i.customer));
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'id'));
  }, [invoices]);

  const dateScopedInvoices = useMemo(
    () => filterInvoices(invoices, { startDate, endDate, search: '' }),
    [invoices, startDate, endDate]
  );

  const customerOptions = useMemo(
    () => getCustomerOptions(dateScopedInvoices),
    [dateScopedInvoices]
  );

  const visibleCustomerOptions = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customerOptions;
    return customerOptions.filter((opt) => opt.customer.toLowerCase().includes(q));
  }, [customerOptions, customerSearch]);

  const selectedCustomerSet = useMemo(
    () => new Set(selectedCustomers.map((c) => c.trim().toUpperCase())),
    [selectedCustomers]
  );

  const selectedApotekCount = useMemo(() => {
    if (selectedCustomers.length === 0) return customerOptions.length;
    return customerOptions.filter((opt) => selectedCustomerSet.has(opt.key)).length;
  }, [customerOptions, selectedCustomers, selectedCustomerSet]);

  const apotekScopedInvoices = useMemo(
    () =>
      filterInvoices(dateScopedInvoices, {
        startDate: '',
        endDate: '',
        search: '',
        selectedCustomers,
      }),
    [dateScopedInvoices, selectedCustomers]
  );

  const excludedIdSet = useMemo(() => new Set(excludedInvoiceIds), [excludedInvoiceIds]);

  const excludedInApotekScope = useMemo(
    () => apotekScopedInvoices.filter((inv) => excludedIdSet.has(inv.id)).length,
    [apotekScopedInvoices, excludedIdSet]
  );

  const selectedInApotekScope = apotekScopedInvoices.length - excludedInApotekScope;

  // Keep unchecked invoices visible in Tabel Detail so users can check/uncheck directly
  const searchScopedInvoices = useMemo(
    () =>
      filterInvoices(apotekScopedInvoices, {
        startDate: '',
        endDate: '',
        search,
      }),
    [apotekScopedInvoices, search]
  );

  const filteredInvoices = useMemo(
    () =>
      filterInvoices(invoices, {
        startDate,
        endDate,
        search,
        selectedCustomers,
        excludedInvoiceIds,
      }),
    [invoices, startDate, endDate, search, selectedCustomers, excludedInvoiceIds]
  );

  const groupedData = useMemo(
    () => groupInvoicesByCustomer(filteredInvoices, sortOrder),
    [filteredInvoices, sortOrder]
  );

  const summary = useMemo(() => computeSummary(groupedData), [groupedData]);

  const cartGroupedData = useMemo(
    () => groupInvoicesByCustomer(cartInvoices, sortOrder),
    [cartInvoices, sortOrder]
  );

  const cartSummary = useMemo(() => computeSummary(cartGroupedData), [cartGroupedData]);

  const isCartView = viewMode === 'cart';
  const activeGroups = isCartView ? cartGroupedData : groupedData;
  const activeSummary = isCartView ? cartSummary : summary;

  const handleFileSelected = useCallback(async (file: File) => {
    setFileError('');
    const lower = file.name.toLowerCase();
    if (!/\.(xlsx|xls|csv|ods)$/.test(lower)) {
      setFileError('Format file belum didukung. Gunakan file Excel (.xlsx, .xls) atau CSV (.csv).');
      return;
    }
    try {
      const parsed = await readExcelFile(file);
      setPendingWorkbook(parsed);
    } catch (err) {
      setFileError(
        err instanceof Error
          ? err.message
          : 'Gagal membaca file Excel. Pastikan file tidak rusak atau terproteksi kata sandi.'
      );
    }
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
  };

  const handleConfirmImport = (
    imported: InvoiceRecord[],
    fileName: string,
    sheetName: string
  ) => {
    setInvoices(imported);
    setIsUsingSample(false);
    setSourceLabel(`${fileName} (${sheetName})`);
    setPendingWorkbook(null);
    setSearch('');
    setSelectedCustomers([]);
    setExcludedInvoiceIds([]);
    setCustomerSearch('');
    const bounds = getDateBounds(imported);
    setStartDate(bounds.minDate);
    setEndDate(bounds.maxDate);
    showNotice(`Berhasil memuat ${imported.length} faktur dari ${fileName}.`);
  };

  const handleResetToSample = () => {
    skipNextAutoSaveRef.current = true;
    clearLastSession();
    setInvoices(SAMPLE_INVOICES);
    setIsUsingSample(true);
    setSourceLabel('Data contoh referensi');
    setStartDate(DEFAULT_FILTER_START);
    setEndDate(DEFAULT_FILTER_END);
    setSearch('');
    setSelectedCustomers([]);
    setExcludedInvoiceIds([]);
    setCartInvoices([]);
    setCustomerSearch('');
    setSortOrder('original');
    setViewMode('grouped');
    setTableZoom(100);
    setOptions({
      bannerDate: DEFAULT_BANNER_DATE,
      showGrandTotal: false,
      blankRowsBetweenGroups: 1,
      showColumnHeaders: false,
      bannerColor: '#61a824',
      shortInvoiceNo: true,
    });
    setLastSavedAt('');
    setFileError('');
    showNotice('Data tersimpan dihapus dan kembali ke contoh referensi.');
  };

  const handleResetFilters = () => {
    setStartDate(dateBounds.minDate);
    setEndDate(dateBounds.maxDate);
    setSearch('');
    setSelectedCustomers([]);
    setExcludedInvoiceIds([]);
    setCustomerSearch('');
  };

  const handleResetSelections = () => {
    setSelectedCustomers([]);
    setExcludedInvoiceIds([]);
    setCustomerSearch('');
  };

  const handleToggleCustomer = (key: string) => {
    const allKeys = customerOptions.map((o) => o.key);
    setSelectedCustomers((prev) => {
      if (prev.length === 0) {
        const next = allKeys.filter((k) => k !== key);
        return next.length === 0 ? ['__NONE__'] : next;
      }
      if (prev.length === 1 && prev[0] === '__NONE__') {
        return allKeys.length === 1 && allKeys[0] === key ? [] : [key];
      }
      const nextSet = new Set(prev.map((c) => c.trim().toUpperCase()));
      if (nextSet.has(key)) nextSet.delete(key);
      else nextSet.add(key);

      if (nextSet.size === 0) return ['__NONE__'];
      if (allKeys.length > 0 && allKeys.every((k) => nextSet.has(k))) return [];
      return Array.from(nextSet);
    });
  };

  const handleToggleInvoice = (id: string) => {
    setExcludedInvoiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleAllVisibleInvoices = (ids: string[], checked: boolean) => {
    const idSet = new Set(ids);
    setExcludedInvoiceIds((prev) => {
      if (checked) {
        return prev.filter((id) => !idSet.has(id));
      }
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return Array.from(next);
    });
  };

  const handlePresetAllDates = () => {
    setStartDate(dateBounds.minDate);
    setEndDate(dateBounds.maxDate);
  };

  const handlePresetScreenshotDate = () => {
    setStartDate(DEFAULT_FILTER_START);
    setEndDate(DEFAULT_FILTER_END);
  };

  const handlePresetNovember = () => {
    setStartDate('2026-11-01');
    setEndDate('2026-11-30');
  };

  const handleAddToCart = () => {
    if (filteredInvoices.length === 0) return;
    const { nextCart, addedCount, skippedCount } = mergeInvoicesIntoCart(
      cartInvoices,
      filteredInvoices
    );
    setCartInvoices(nextCart);
    if (addedCount > 0 && skippedCount > 0) {
      showNotice(
        `${addedCount} faktur masuk ke Keranjang (${skippedCount} sudah ada). Total: ${nextCart.length} faktur.`
      );
    } else if (addedCount > 0) {
      showNotice(
        `${addedCount} faktur dimasukkan ke Keranjang (total ${nextCart.length} faktur).`
      );
    } else {
      showNotice('Semua faktur yang dipilih sudah ada di Keranjang.');
    }
  };

  const handleRemoveFromCart = (id: string) => {
    const target = cartInvoices.find((i) => i.id === id);
    setCartInvoices((prev) => removeInvoiceFromCart(prev, id));
    if (target) {
      showNotice(`Faktur ${target.invoiceNo} (${target.customer}) dikeluarkan dari Keranjang.`);
    }
  };

  const handleRemoveCustomerFromCart = (customerName: string) => {
    setCartInvoices((prev) => removeCustomerFromCart(prev, customerName));
    showNotice(`Semua faktur ${customerName} dikeluarkan dari Keranjang.`);
  };

  const handleClearCart = () => {
    setCartInvoices([]);
    showNotice('Keranjang tagihan dikosongkan.');
  };

  const handleExportExcel = async () => {
    if (activeGroups.length === 0 || exporting) return;
    setExporting(true);
    try {
      const rangeTag = isCartView
        ? `keranjang-${options.bannerDate || 'gabungan'}`
        : startDate && endDate
          ? startDate === endDate
            ? startDate
            : `${startDate}_sd_${endDate}`
          : 'semua-tanggal';
      await exportGroupedExcel(activeGroups, options, `rekap-tagihan-${rangeTag}.xlsx`);
      showNotice(
        isCartView
          ? 'File Excel gabungan dari Keranjang berhasil diunduh.'
          : 'File Excel terformat berhasil diunduh.'
      );
    } catch {
      setFileError('Terjadi kendala saat membuat file Excel. Silakan coba lagi.');
    } finally {
      setExporting(false);
    }
  };

  const handleCopyTsv = async () => {
    if (activeGroups.length === 0) return;
    const tsv = buildClipboardTsv(activeGroups, options);
    try {
      await navigator.clipboard.writeText(tsv);
      setCopiedState(true);
      showNotice('Tabel disalin. Siap ditempel (Ctrl+V) ke Excel.');
      window.setTimeout(() => setCopiedState(false), 2000);
    } catch {
      setFileError('Tidak dapat menyalin otomatis. Gunakan tombol Unduh Excel.');
    }
  };

  const handleSaveInvoice = (data: {
    id?: string;
    customer: string;
    date: string;
    invoiceNo: string;
    amount: number;
  }) => {
    if (data.id) {
      setInvoices((prev) =>
        prev.map((inv) =>
          inv.id === data.id
            ? { ...inv, customer: data.customer, date: data.date, invoiceNo: data.invoiceNo, amount: data.amount }
            : inv
        )
      );
      setCartInvoices((prev) =>
        prev.map((inv) =>
          inv.id === data.id
            ? { ...inv, customer: data.customer, date: data.date, invoiceNo: data.invoiceNo, amount: data.amount }
            : inv
        )
      );
      showNotice(`Faktur ${data.invoiceNo} diperbarui.`);
    } else {
      const newRecord: InvoiceRecord = {
        id: `manual-${Date.now()}`,
        customer: data.customer,
        date: data.date,
        invoiceNo: data.invoiceNo,
        amount: data.amount,
        orderIndex: invoices.length > 0 ? Math.max(...invoices.map((i) => i.orderIndex)) + 1 : 0,
      };
      setInvoices((prev) => [...prev, newRecord]);
      if (isCartView) {
        setCartInvoices((prev) => mergeInvoicesIntoCart(prev, [newRecord]).nextCart);
      }
      // Expand date filter & customer filter if needed so newly added invoice is immediately visible
      if (startDate && data.date < startDate) setStartDate(data.date);
      if (endDate && data.date > endDate) setEndDate(data.date);
      const newKey = data.customer.trim().toUpperCase();
      setSelectedCustomers((prev) => {
        if (prev.length === 0) return prev;
        if (prev.length === 1 && prev[0] === '__NONE__') return [newKey];
        if (prev.some((c) => c.trim().toUpperCase() === newKey)) return prev;
        return [...prev, newKey];
      });
      showNotice(`Faktur ${data.invoiceNo} ditambahkan.`);
    }
    setAddModalOpen(false);
    setEditingInvoice(null);
  };

  const handleDeleteInvoice = (id: string) => {
    const target = invoices.find((i) => i.id === id);
    setInvoices((prev) => prev.filter((i) => i.id !== id));
    setExcludedInvoiceIds((prev) => prev.filter((item) => item !== id));
    setCartInvoices((prev) => removeInvoiceFromCart(prev, id));
    if (target) {
      showNotice(`Faktur ${target.invoiceNo} (${target.customer}) dihapus.`);
    }
  };

  const activeRangeLabel = useMemo(() => {
    if (!startDate && !endDate) return 'Semua tanggal';
    if (startDate && endDate && startDate === endDate) return formatDateID(startDate);
    if (startDate && endDate) return `${formatDateID(startDate)} – ${formatDateID(endDate)}`;
    if (startDate) return `Mulai ${formatDateID(startDate)}`;
    return `Sampai ${formatDateID(endDate)}`;
  }, [startDate, endDate]);

  return (
    <div
      className="min-h-screen flex flex-col bg-[var(--canvas)] text-[var(--ink)] relative"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,.ods"
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="Pilih file Excel daftar tagihan"
      />

      {/* Full-window drag-and-drop overlay */}
      {isDragging && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#17201b]/50 p-6 pointer-events-none"
          aria-hidden="true"
        >
          <div className="bg-white border-2 border-dashed border-[var(--excel-green)] px-10 py-8 text-center">
            <FileSpreadsheet className="w-10 h-10 text-[var(--excel-green-dark)] mx-auto mb-3" />
            <p className="text-[16px] font-semibold text-[#17201b]">
              Lepaskan file Excel di sini
            </p>
            <p className="text-[13px] text-[#526058] mt-1">
              Mendukung .xlsx, .xls, .csv, atau .ods
            </p>
          </div>
        </div>
      )}

      {/* Top Bar Contract: 3 clean single-line zones */}
      <header className="no-print sticky top-0 z-30 h-[56px] sm:h-[60px] bg-white border-b border-[var(--border)] px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="text-[16px] sm:text-[17px] font-bold tracking-[-0.015em] text-[#17201b] whitespace-nowrap shrink-0"
        >
          Ubah Format Tagihan
        </a>

        <nav className="hidden md:flex items-center gap-6 text-[13.5px] font-medium" aria-label="Tampilan laporan">
          <button
            type="button"
            onClick={() => setViewMode('grouped')}
            className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'grouped'
                ? 'border-[var(--excel-green-dark)] text-[#17201b] font-semibold'
                : 'border-transparent text-[#526058] hover:text-[#17201b]'
            }`}
          >
            Rekap Excel
          </button>
          <button
            type="button"
            onClick={() => setViewMode('flat')}
            className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'flat'
                ? 'border-[var(--excel-green-dark)] text-[#17201b] font-semibold'
                : 'border-transparent text-[#526058] hover:text-[#17201b]'
            }`}
          >
            Tabel Detail
          </button>
          <button
            type="button"
            onClick={() => setViewMode('cart')}
            data-testid="nav-cart"
            className={`inline-flex items-center gap-1.5 py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'cart'
                ? 'border-[var(--excel-green-dark)] text-[#17201b] font-semibold'
                : 'border-transparent text-[#526058] hover:text-[#17201b]'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
            <span>
              Keranjang
              {cartInvoices.length > 0 && (
                <span className="ml-1 font-mono tabular-nums text-[12.5px] text-[var(--excel-green-dark)]" data-testid="nav-cart-count">
                  ({cartInvoices.length})
                </span>
              )}
            </span>
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => void handleExportExcel()}
            disabled={activeGroups.length === 0 || exporting}
            className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-[13px] font-semibold text-white bg-[var(--excel-green-dark)] hover:bg-[#3f7214] disabled:opacity-45 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{exporting ? 'Menyiapkan...' : 'Unduh Excel'}</span>
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <main id="top" className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* Left Filter & Format Sidebar */}
          <aside
            className="no-print w-full lg:w-[300px] lg:shrink-0 bg-white border border-[var(--border)] divide-y divide-[var(--border)]"
            aria-label="Filter dan pengaturan laporan"
          >
            {/* Section 1: File Excel Source */}
            <section className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-[#17201b]">
                  File Sumber Excel
                </h2>
                {!isUsingSample && (
                  <button
                    type="button"
                    onClick={handleResetToSample}
                    className="text-[12px] text-[#526058] hover:text-[#17201b] underline whitespace-nowrap"
                  >
                    Data contoh
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-3 px-4 border border-dashed border-[#8ea394] hover:border-[var(--excel-green-dark)] bg-[#f8faf8] hover:bg-[var(--excel-green-soft)] rounded-md transition-colors flex flex-col items-center gap-1 text-center cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[var(--excel-green-dark)]" />
                <span className="text-[13px] font-semibold text-[#17201b]">
                  Impor File Excel
                </span>
                <span className="text-[11.5px] text-[#526058]">
                  Klik atau seret .xlsx, .xls, .csv
                </span>
              </button>

              <div className="flex items-center justify-between text-[12px] text-[#526058] gap-2">
                <span className="truncate" title={sourceLabel}>
                  {sourceLabel}
                </span>
                <span className="font-mono tabular-nums shrink-0 text-[#35423a]">
                  {invoices.length} brs
                </span>
              </div>

              <button
                type="button"
                onClick={() => void downloadSampleTemplateXlsx(SAMPLE_INVOICES)}
                className="text-[12px] font-medium text-[var(--excel-green-dark)] hover:underline inline-flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Unduh contoh file Excel sumber</span>
              </button>
            </section>

            {/* Section 2: Date Range Filter */}
            <section className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-[#17201b]">
                  Rentang Tanggal Faktur
                </h2>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-[12px] text-[#526058] hover:text-[#17201b] inline-flex items-center gap-1"
                  title="Tampilkan semua tanggal"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                <div>
                  <label
                    htmlFor="filter-start-date"
                    className="block text-[12px] font-medium text-[#435048] mb-1"
                  >
                    Dari Tanggal
                  </label>
                  <input
                    id="filter-start-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full h-9 px-3 text-[13px] font-mono tabular-nums border border-[var(--border)] bg-white rounded-md focus:outline-none focus:border-[var(--excel-green-dark)] focus:ring-2 focus:ring-[var(--excel-green)]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="filter-end-date"
                    className="block text-[12px] font-medium text-[#435048] mb-1"
                  >
                    Sampai Tanggal
                  </label>
                  <input
                    id="filter-end-date"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full h-9 px-3 text-[13px] font-mono tabular-nums border border-[var(--border)] bg-white rounded-md focus:outline-none focus:border-[var(--excel-green-dark)] focus:ring-2 focus:ring-[var(--excel-green)]/20"
                  />
                </div>
              </div>

              {/* Quick preset buttons */}
              <div className="flex flex-wrap gap-1.5">
                {isUsingSample && (
                  <>
                    <button
                      type="button"
                      onClick={handlePresetScreenshotDate}
                      className={`px-2.5 py-1 text-[11.5px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                        startDate === DEFAULT_FILTER_START && endDate === DEFAULT_FILTER_END
                          ? 'bg-[var(--excel-green-soft)] border-[#8dc25f] text-[#284b0d]'
                          : 'bg-white border-[var(--border)] text-[#435048] hover:bg-[#f4f6f4]'
                      }`}
                    >
                      30 Nov 2026
                    </button>
                    <button
                      type="button"
                      onClick={handlePresetNovember}
                      className={`px-2.5 py-1 text-[11.5px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                        startDate === '2026-11-01' && endDate === '2026-11-30'
                          ? 'bg-[var(--excel-green-soft)] border-[#8dc25f] text-[#284b0d]'
                          : 'bg-white border-[var(--border)] text-[#435048] hover:bg-[#f4f6f4]'
                      }`}
                    >
                      Nov 2026
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handlePresetAllDates}
                  className={`px-2.5 py-1 text-[11.5px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                    startDate === dateBounds.minDate && endDate === dateBounds.maxDate
                      ? 'bg-[var(--excel-green-soft)] border-[#8dc25f] text-[#284b0d]'
                      : 'bg-white border-[var(--border)] text-[#435048] hover:bg-[#f4f6f4]'
                  }`}
                >
                  Semua ({invoices.length})
                </button>
              </div>

              {/* Search */}
              <div>
                <label
                  htmlFor="filter-search"
                  className="block text-[12px] font-medium text-[#435048] mb-1"
                >
                  Cari Pelanggan / No. Faktur
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#6d7a72] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="filter-search"
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Misal: RAYA atau 017705, 018533"
                    className="w-full h-9 pl-9 pr-3 text-[13px] border border-[var(--border)] bg-white rounded-md focus:outline-none focus:border-[var(--excel-green-dark)] focus:ring-2 focus:ring-[var(--excel-green)]/20"
                  />
                </div>
              </div>
            </section>

            {/* Section 2b: Pilih Apotek & Faktur */}
            <section className="p-4 space-y-2.5" aria-label="Filter apotek dan faktur">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-[#17201b]">
                  Pilih Apotek
                  <span className="ml-1.5 font-mono tabular-nums text-[11.5px] font-normal text-[#5e6b63]">
                    {selectedApotekCount}/{customerOptions.length}
                  </span>
                </h2>
                {customerOptions.length > 0 && (
                  <div className="flex items-center gap-1.5 text-[11.5px]">
                    <button
                      type="button"
                      onClick={() => setSelectedCustomers([])}
                      className="text-[var(--excel-green-dark)] hover:underline cursor-pointer"
                    >
                      Semua
                    </button>
                    <span className="text-[#b8c2bb]" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setSelectedCustomers(['__NONE__'])}
                      className="text-[#526058] hover:text-[#17201b] hover:underline cursor-pointer"
                    >
                      Kosongkan
                    </button>
                  </div>
                )}
              </div>

              {customerOptions.length > 5 && (
                <input
                  type="search"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Cari nama apotek..."
                  aria-label="Cari nama apotek"
                  className="w-full h-8 px-2.5 text-[12.5px] border border-[var(--border)] bg-white rounded-md focus:outline-none focus:border-[var(--excel-green-dark)] focus:ring-2 focus:ring-[var(--excel-green)]/20"
                />
              )}

              {customerOptions.length === 0 ? (
                <p className="text-[12px] text-[#68756d] py-1">
                  Tidak ada apotek di rentang tanggal ini.
                </p>
              ) : (
                <div
                  className="max-h-[188px] overflow-y-auto divide-y divide-[#eef1ee] border border-[var(--border)] rounded-md bg-[#fcfdfc]"
                  data-testid="apotek-checklist"
                >
                  {visibleCustomerOptions.map((opt) => {
                    const checked =
                      selectedCustomers.length === 0 || selectedCustomerSet.has(opt.key);
                    return (
                      <label
                        key={opt.key}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[12.5px] hover:bg-[#f1f6ec] cursor-pointer select-none"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleCustomer(opt.key)}
                            className="w-3.5 h-3.5 rounded border-[var(--border)] accent-[var(--excel-green-dark)] shrink-0 cursor-pointer"
                          />
                          <span
                            className={`truncate ${
                              checked ? 'text-[#17201b] font-medium' : 'text-[#78847c]'
                            }`}
                            title={opt.customer}
                          >
                            {opt.customer}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-[#607067] shrink-0">
                          {opt.count}
                        </span>
                      </label>
                    );
                  })}
                  {visibleCustomerOptions.length === 0 && (
                    <p className="px-2.5 py-3 text-[12px] text-[#68756d] text-center">
                      Apotek tidak ditemukan.
                    </p>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setSelectInvoicesOpen(true)}
                disabled={apotekScopedInvoices.length === 0}
                className={`w-full inline-flex items-center justify-between gap-2 px-3 py-2 text-[12.5px] font-medium border rounded-md transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  excludedInApotekScope > 0
                    ? 'bg-[var(--excel-green-soft)] border-[#8dc25f] text-[#284b0d]'
                    : 'bg-white border-[var(--border)] text-[#17201b] hover:bg-[#f2f6f2]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <ListChecks className="w-3.5 h-3.5 text-[var(--excel-green-dark)] shrink-0" />
                  <span>Pilih Beberapa Faktur</span>
                </span>
                <span className="font-mono tabular-nums text-[11.5px]" data-testid="select-invoices-count">
                  {selectedInApotekScope}/{apotekScopedInvoices.length}
                </span>
              </button>
            </section>

            {/* Section 3: Format Hasil Excel */}
            <section className="p-4 space-y-3">
              <h2 className="text-[13px] font-semibold text-[#17201b]">
                Format Hasil Excel
              </h2>

              <div className="grid grid-cols-1 gap-2.5">
                <div>
                  <label
                    htmlFor="banner-date-input"
                    className="block text-[12px] font-medium text-[#435048] mb-1"
                  >
                    Tanggal di Bar Hijau
                  </label>
                  <input
                    id="banner-date-input"
                    type="date"
                    value={options.bannerDate}
                    onChange={(e) => setOptions((prev) => ({ ...prev, bannerDate: e.target.value }))}
                    className="w-full h-9 px-3 text-[13px] font-mono tabular-nums border border-[var(--border)] bg-white rounded-md focus:outline-none focus:border-[var(--excel-green-dark)] focus:ring-2 focus:ring-[var(--excel-green)]/20"
                  />
                </div>

                <div>
                  <span className="block text-[12px] font-medium text-[#435048] mb-1.5">
                    Warna Bar Tanggal
                  </span>
                  <div className="flex items-center gap-2">
                    {BANNER_SWATCHES.map((swatch) => (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => setOptions((prev) => ({ ...prev, bannerColor: swatch.hex }))}
                        aria-label={swatch.label}
                        title={swatch.label}
                        style={{ backgroundColor: swatch.hex }}
                        className={`w-6 h-6 rounded-sm border cursor-pointer transition-transform ${
                          options.bannerColor === swatch.hex
                            ? 'ring-2 ring-offset-2 ring-[#17201b] border-black/20'
                            : 'border-black/15 hover:scale-105'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="group-sort-select"
                  className="block text-[12px] font-medium text-[#435048] mb-1"
                >
                  Urutan Pelanggan
                </label>
                <select
                  id="group-sort-select"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as GroupSortOrder)}
                  className="w-full h-10 px-3 text-[13px] border border-[var(--border)] bg-white rounded-md focus-visible:outline-2 focus-visible:outline-[var(--excel-green)]"
                >
                  <option value="original">Sesuai urutan file asli</option>
                  <option value="alpha">Nama pelanggan (A – Z)</option>
                  <option value="amount-desc">Subtotal terbesar</option>
                  <option value="amount-asc">Subtotal terkecil</option>
                </select>
              </div>

              <div>
                <span className="block text-[12px] font-medium text-[#435048] mb-1.5">
                  Baris Kosong Antar Grup
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#eef2ef] rounded-md">
                  {([0, 1, 2] as const).map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setOptions((prev) => ({ ...prev, blankRowsBetweenGroups: count }))}
                      className={`py-1.5 text-[12.5px] font-medium rounded-sm transition-colors cursor-pointer ${
                        options.blankRowsBetweenGroups === count
                          ? 'bg-white text-[#17201b] font-semibold'
                          : 'text-[#526058] hover:text-[#17201b]'
                      }`}
                    >
                      {count} baris
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2.5 text-[13px] text-[#35423a] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={options.showColumnHeaders}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, showColumnHeaders: e.target.checked }))
                    }
                    className="rounded border-[var(--border)] accent-[var(--excel-green-dark)]"
                  />
                  <span>Tampilkan judul kolom</span>
                </label>

                <label className="flex items-center gap-2.5 text-[13px] text-[#35423a] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={options.showGrandTotal}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, showGrandTotal: e.target.checked }))
                    }
                    className="rounded border-[var(--border)] accent-[var(--excel-green-dark)]"
                  />
                  <span>Tampilkan total keseluruhan</span>
                </label>

                <label className="flex items-center gap-2.5 text-[13px] text-[#35423a] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(options.shortInvoiceNo)}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, shortInvoiceNo: e.target.checked }))
                    }
                    className="rounded border-[var(--border)] accent-[var(--excel-green-dark)]"
                  />
                  <span>Ringkas No. Faktur (mis. 017705)</span>
                </label>
              </div>
            </section>

            {/* Section 4: Simpan Proses Terakhir */}
            <section className="p-4 space-y-2.5 bg-[#fafbfa]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-[#17201b]">
                  Proses Terakhir
                </h2>
                {lastSavedAt && (
                  <button
                    type="button"
                    onClick={handleResetToSample}
                    className="text-[12px] text-[#526058] hover:text-[#b91c1c] underline whitespace-nowrap cursor-pointer"
                  >
                    Hapus simpanan
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleSaveSessionNow}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-[12.5px] font-semibold text-[#17201b] bg-white border border-[var(--border)] hover:bg-[#eef6e7] hover:border-[#8dc25f] rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[var(--excel-green-dark)]" />
                <span>Simpan Proses</span>
              </button>

              <p className="text-[11.5px] text-[#526058]" data-testid="saved-status">
                {lastSavedAt
                  ? `Tersimpan otomatis · ${formatSavedTimeID(lastSavedAt)}`
                  : 'Perubahan disimpan otomatis di browser ini.'}
              </p>
            </section>
          </aside>

          {/* Right Primary Output Area */}
          <div className="flex-1 min-w-0 w-full space-y-4">
            {/* Error Banner */}
            {fileError && (
              <div
                role="alert"
                className="no-print flex items-center justify-between gap-4 px-4 py-3 bg-red-50 border border-red-200 text-[13px] text-red-900"
              >
                <span>{fileError}</span>
                <button
                  type="button"
                  onClick={() => setFileError('')}
                  className="text-red-700 hover:text-red-950 font-medium whitespace-nowrap"
                >
                  Tutup
                </button>
              </div>
            )}

            {/* Action Notice */}
            {notice && (
              <div
                role="status"
                aria-live="polite"
                className="no-print px-4 py-2.5 bg-[var(--excel-green-soft)] border border-[#a5d080] text-[13px] text-[#22410a]"
              >
                {notice}
              </div>
            )}

            {/* Mobile View Switcher (hidden on md+ where top bar nav is shown) */}
            <div className="no-print md:hidden flex items-center gap-1 p-1 bg-[#e9eeea] rounded-md w-full">
              <button
                type="button"
                onClick={() => setViewMode('grouped')}
                className={`flex-1 py-2 text-[13px] font-medium rounded-sm transition-colors whitespace-nowrap ${
                  viewMode === 'grouped'
                    ? 'bg-white text-[#17201b] font-semibold'
                    : 'text-[#526058]'
                }`}
              >
                Rekap Excel
              </button>
              <button
                type="button"
                onClick={() => setViewMode('flat')}
                className={`flex-1 py-2 text-[12.5px] font-medium rounded-sm transition-colors whitespace-nowrap ${
                  viewMode === 'flat'
                    ? 'bg-white text-[#17201b] font-semibold'
                    : 'text-[#526058]'
                }`}
              >
                Tabel Detail
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cart')}
                className={`flex-1 inline-flex items-center justify-center gap-1 py-2 text-[12.5px] font-medium rounded-sm transition-colors whitespace-nowrap ${
                  viewMode === 'cart'
                    ? 'bg-white text-[#17201b] font-semibold'
                    : 'text-[#526058]'
                }`}
              >
                <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Keranjang{cartInvoices.length > 0 ? ` (${cartInvoices.length})` : ''}
                </span>
              </button>
            </div>

            {/* Heading, Summary Metadata & Sheet Actions */}
            <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-3 border-b border-[var(--border)]">
              <div>
                <h1 className="text-[22px] sm:text-[24px] font-bold tracking-[-0.02em] text-[#17201b] text-balance">
                  {isCartView ? 'Keranjang Tagihan' : 'Hasil Filter Tagihan'}
                </h1>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13.5px] text-[#526058] mt-1">
                  <span className="font-mono tabular-nums text-[#2c3831]">
                    {isCartView
                      ? cartInvoices.length > 0
                        ? 'Gabungan beberapa apotek'
                        : 'Belum ada faktur'
                      : activeRangeLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums" data-testid="summary-customers">
                    {activeSummary.customerCount} pelanggan
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums" data-testid="summary-invoices">
                    {activeSummary.invoiceCount} faktur
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums font-semibold text-[#17201b]" data-testid="summary-total">
                    {formatRupiah(activeSummary.grandTotal)}
                  </span>
                  {!isCartView && (selectedCustomers.length > 0 || excludedInApotekScope > 0) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={handleResetSelections}
                        className="text-[12.5px] font-medium text-[var(--excel-green-dark)] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Reset pilihan
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {!isCartView && (
                  <button
                    type="button"
                    onClick={handleAddToCart}
                    disabled={filteredInvoices.length === 0}
                    data-testid="add-to-cart-btn"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-semibold text-[#22410a] bg-[var(--excel-green-soft)] border border-[#7cb846] hover:bg-[#e1f1d3] disabled:opacity-45 disabled:cursor-not-allowed rounded-md whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <ShoppingCart className="w-3.5 h-3.5 text-[var(--excel-green-dark)]" />
                    <span>Masukkan ke Keranjang</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setEditingInvoice(null);
                    setAddModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium text-[#17201b] bg-white border border-[var(--border)] hover:bg-[#f2f5f2] rounded-md whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Faktur</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyTsv()}
                  disabled={activeGroups.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium text-[#17201b] bg-white border border-[var(--border)] hover:bg-[#f2f5f2] disabled:opacity-45 rounded-md whitespace-nowrap cursor-pointer"
                >
                  {copiedState ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[var(--excel-green-dark)]" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin ke Excel</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={activeGroups.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium text-[#17201b] bg-white border border-[var(--border)] hover:bg-[#f2f5f2] disabled:opacity-45 rounded-md whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak</span>
                </button>

                {isCartView && (
                  <button
                    type="button"
                    onClick={handleClearCart}
                    disabled={cartInvoices.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium text-[#991b1b] bg-white border border-[var(--border)] hover:bg-red-50 hover:border-red-200 disabled:opacity-45 disabled:cursor-not-allowed rounded-md whitespace-nowrap cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Kosongkan</span>
                  </button>
                )}
              </div>
            </div>

            {/* Sheet Output or Empty State */}
            {isCartView ? (
              cartGroupedData.length === 0 ? (
                <div className="bg-white border border-[var(--border)] px-6 py-16 text-center">
                  <ShoppingCart className="w-9 h-9 text-[#8b9990] mx-auto mb-3" />
                  <h2 className="text-[16px] font-semibold text-[#17201b]">
                    Keranjang tagihan masih kosong
                  </h2>
                  <p className="text-[13.5px] text-[#526058] mt-1 max-w-md mx-auto">
                    Filter tanggal, pilih apotek atau faktur yang diinginkan di Rekap Excel, lalu klik tombol Masukkan ke Keranjang untuk menggabungkan beberapa apotek sekaligus.
                  </p>
                  <button
                    type="button"
                    onClick={() => setViewMode('grouped')}
                    className="mt-5 px-4 py-2 text-[13px] font-semibold text-white bg-[var(--excel-green-dark)] hover:bg-[#3f7214] rounded-md cursor-pointer"
                  >
                    Kembali ke Rekap Excel
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Compact apotek list inside cart for quick removal */}
                  <div
                    className="no-print flex flex-wrap items-center gap-2 bg-white border border-[var(--border)] px-3.5 py-2.5 text-[12.5px]"
                    data-testid="cart-apotek-list"
                  >
                    <span className="text-[#526058] font-medium mr-1">Apotek di keranjang:</span>
                    {cartGroupedData.map((group) => (
                      <span
                        key={group.customer}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#f5f8f4] border border-[#d6e0d4] rounded-md text-[#17201b]"
                      >
                        <span className="font-medium">{group.customer}</span>
                        <span className="font-mono tabular-nums text-[11.5px] text-[#526058]">
                          ({group.invoices.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomerFromCart(group.customer)}
                          aria-label={`Keluarkan ${group.customer} dari keranjang`}
                          title={`Keluarkan ${group.customer} dari keranjang`}
                          className="ml-0.5 p-0.5 text-[#68756d] hover:text-[#b91c1c] rounded cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>

                  <div>
                    <TableZoomControls
                      zoom={tableZoom}
                      label="Tampilan Rekap Keranjang"
                      onChange={setTableZoom}
                    />
                    <div className="w-full overflow-x-auto">
                      <div className="table-zoom-stage" style={{ zoom: tableZoom / 100 }}>
                        <SpreadsheetPreview
                          groups={cartGroupedData}
                          options={options}
                          deleteActionLabel="Keluarkan dari keranjang"
                          onEditInvoice={(inv) => {
                            setEditingInvoice(inv);
                            setAddModalOpen(true);
                          }}
                          onDeleteInvoice={handleRemoveFromCart}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )
            ) : viewMode === 'flat' && searchScopedInvoices.length > 0 ? (
              <div>
                <TableZoomControls
                  zoom={tableZoom}
                  label="Tampilan Tabel Detail"
                  onChange={setTableZoom}
                />
                <div className="w-full overflow-x-auto">
                  <div className="table-zoom-stage" style={{ zoom: tableZoom / 100 }}>
                    <FlatTableView
                      invoices={searchScopedInvoices}
                      excludedInvoiceIds={excludedInvoiceIds}
                      shortInvoiceNo={Boolean(options.shortInvoiceNo)}
                      onToggleInvoice={handleToggleInvoice}
                      onToggleAllVisible={handleToggleAllVisibleInvoices}
                      onEditInvoice={(inv) => {
                        setEditingInvoice(inv);
                        setAddModalOpen(true);
                      }}
                      onDeleteInvoice={handleDeleteInvoice}
                    />
                  </div>
                </div>
              </div>
            ) : groupedData.length === 0 ? (
              <div className="bg-white border border-[var(--border)] px-6 py-16 text-center">
                <FileSpreadsheet className="w-9 h-9 text-[#8b9990] mx-auto mb-3" />
                <h2 className="text-[16px] font-semibold text-[#17201b]">
                  {dateScopedInvoices.length > 0
                    ? 'Belum ada apotek atau faktur yang dipilih'
                    : 'Tidak ada faktur dalam filter ini'}
                </h2>
                <p className="text-[13.5px] text-[#526058] mt-1 max-w-md mx-auto">
                  {dateScopedInvoices.length > 0
                    ? 'Centang apotek atau faktur di panel kiri untuk menampilkan kembali tagihan pada rentang tanggal ini.'
                    : 'Ubah rentang tanggal atau kata kunci pencarian untuk menampilkan kembali tagihan faktur Anda.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 mt-5">
                  {(selectedCustomers.length > 0 || excludedInApotekScope > 0) && (
                    <button
                      type="button"
                      onClick={handleResetSelections}
                      className="px-4 py-2 text-[13px] font-semibold text-white bg-[var(--excel-green-dark)] hover:bg-[#3f7214] rounded-md cursor-pointer"
                    >
                      Pilih Semua Apotek & Faktur
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className={`px-4 py-2 text-[13px] rounded-md cursor-pointer ${
                      selectedCustomers.length > 0 || excludedInApotekScope > 0
                        ? 'font-medium text-[#17201b] bg-white border border-[var(--border)] hover:bg-[#f4f6f4]'
                        : 'font-semibold text-white bg-[var(--excel-green-dark)] hover:bg-[#3f7214]'
                    }`}
                  >
                    Tampilkan Semua Tanggal
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 text-[13px] font-medium text-[#17201b] bg-white border border-[var(--border)] hover:bg-[#f4f6f4] rounded-md cursor-pointer"
                  >
                    Impor Excel Lain
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <TableZoomControls
                  zoom={tableZoom}
                  label="Tampilan Rekap Excel"
                  onChange={setTableZoom}
                />
                <div className="w-full overflow-x-auto">
                  <div className="table-zoom-stage" style={{ zoom: tableZoom / 100 }}>
                    <SpreadsheetPreview
                      groups={groupedData}
                      options={options}
                      onEditInvoice={(inv) => {
                        setEditingInvoice(inv);
                        setAddModalOpen(true);
                      }}
                      onDeleteInvoice={handleDeleteInvoice}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Quiet helper note */}
            {activeGroups.length > 0 && (
              <p className="no-print text-[12.5px] text-[#5e6b63] pt-1">
                {isCartView
                  ? 'Tombol Unduh Excel, Salin ke Excel, dan Cetak di atas akan mengekspor seluruh gabungan tagihan yang ada di Keranjang.'
                  : 'File Excel hasil unduhan otomatis berisi rumus SUM di setiap subtotal pelanggan dan format Rupiah.'}
                {!isCartView && isUsingSample && ' Impor file Excel asli Anda melalui panel kiri untuk memproses data Anda sendiri.'}
              </p>
            )}
          </div>
        </div>
      </main>

      {/* Modals */}
      <ImportMappingModal
        workbook={pendingWorkbook}
        onClose={() => setPendingWorkbook(null)}
        onConfirm={handleConfirmImport}
      />

      <AddInvoiceModal
        open={addModalOpen}
        editingInvoice={editingInvoice}
        defaultDate={endDate || DEFAULT_FILTER_END}
        existingCustomers={existingCustomers}
        onClose={() => {
          setAddModalOpen(false);
          setEditingInvoice(null);
        }}
        onSave={handleSaveInvoice}
      />

      <SelectInvoicesModal
        open={selectInvoicesOpen}
        candidateInvoices={apotekScopedInvoices}
        excludedInvoiceIds={excludedInvoiceIds}
        shortInvoiceNo={Boolean(options.shortInvoiceNo)}
        onClose={() => setSelectInvoicesOpen(false)}
        onApply={(nextExcluded) => {
          setExcludedInvoiceIds(nextExcluded);
          setSelectInvoicesOpen(false);
        }}
      />
    </div>
  );
}
