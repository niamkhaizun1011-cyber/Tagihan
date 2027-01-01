import React, { useEffect, useMemo, useState } from 'react';
import { X, AlertCircle, Check } from 'lucide-react';
import type { ColumnMapping, InvoiceRecord, ParsedWorkbook } from '../types/invoice';
import {
  columnLetter,
  detectHeaderAndMapping,
  extractInvoicesFromRows,
  formatDateID,
  formatRupiah,
} from '../utils/invoiceLogic';

interface ImportMappingModalProps {
  workbook: ParsedWorkbook | null;
  onClose: () => void;
  onConfirm: (invoices: InvoiceRecord[], fileName: string, sheetName: string) => void;
}

export const ImportMappingModal: React.FC<ImportMappingModalProps> = ({
  workbook,
  onClose,
  onConfirm,
}) => {
  const [sheetIdx, setSheetIdx] = useState(0);
  const [headerRowIndex, setHeaderRowIndex] = useState(0);
  const [forwardFill, setForwardFill] = useState(true);
  const [forwardFillDate, setForwardFillDate] = useState(true);
  const [mapping, setMapping] = useState<ColumnMapping>({
    customerCol: 0,
    dateCol: 1,
    invoiceNoCol: 2,
    amountCol: 3,
  });

  const activeSheet = workbook?.sheets[sheetIdx];

  // Auto-detect header row & column mapping whenever workbook or sheet changes
  useEffect(() => {
    if (!activeSheet) return;
    const detected = detectHeaderAndMapping(activeSheet.rows);
    setHeaderRowIndex(detected.headerRowIndex);
    setMapping(detected.mapping);
  }, [activeSheet]);

  // Reset sheet index when a new workbook arrives
  useEffect(() => {
    if (workbook) {
      setSheetIdx(0);
    }
  }, [workbook]);

  // Escape key closes modal
  useEffect(() => {
    if (!workbook) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [workbook, onClose]);

  const columnOptions = useMemo(() => {
    if (!activeSheet) return [];
    const maxCols = activeSheet.rows.reduce((max, row) => Math.max(max, row ? row.length : 0), 0);
    const headerRow = headerRowIndex >= 0 ? activeSheet.rows[headerRowIndex] || [] : [];
    return Array.from({ length: maxCols }, (_, idx) => {
      const label = String(headerRow[idx] ?? '').trim();
      return {
        index: idx,
        label: label ? `${columnLetter(idx)} — ${label}` : `Kolom ${columnLetter(idx)}`,
      };
    });
  }, [activeSheet, headerRowIndex]);

  const parsedPreview = useMemo(() => {
    if (!activeSheet) return [];
    return extractInvoicesFromRows(activeSheet.rows, headerRowIndex, mapping, {
      forwardFillCustomer: forwardFill,
      forwardFillDate,
    });
  }, [activeSheet, headerRowIndex, mapping, forwardFill, forwardFillDate]);

  if (!workbook || !activeSheet) return null;

  const isMappingComplete =
    mapping.customerCol >= 0 && mapping.dateCol >= 0 && mapping.amountCol >= 0;

  const handleConfirm = () => {
    if (!isMappingComplete || parsedPreview.length === 0) return;
    onConfirm(parsedPreview, workbook.fileName, activeSheet.name);
  };

  const updateMap = (field: keyof ColumnMapping, value: string) => {
    const idx = Number(value);
    setMapping((prev) => ({ ...prev, [field]: idx }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-3xl bg-white border border-[var(--border)] shadow-xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[var(--border)]">
          <div className="min-w-0">
            <h2 id="import-modal-title" className="text-[17px] font-semibold text-[#17201b]">
              Sesuaikan Kolom Excel
            </h2>
            <p className="text-[13px] text-[#526058] truncate mt-0.5">
              {workbook.fileName} · {activeSheet.rows.length} baris terbaca
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog impor"
            className="p-1.5 text-[#526058] hover:text-[#17201b] hover:bg-[#eef2ef] rounded"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {workbook.sheets.length > 1 && (
              <div>
                <label htmlFor="sheet-select" className="block text-[12.5px] font-medium text-[#35423a] mb-1.5">
                  Pilih Sheet
                </label>
                <select
                  id="sheet-select"
                  value={sheetIdx}
                  onChange={(e) => setSheetIdx(Number(e.target.value))}
                  className="w-full h-10 px-3 text-[13.5px] border border-[var(--border)] bg-white rounded-md focus-visible:outline-2 focus-visible:outline-[var(--excel-green)]"
                >
                  {workbook.sheets.map((s, idx) => (
                    <option key={s.name} value={idx}>
                      {s.name} ({s.rows.length} baris)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="header-row-select" className="block text-[12.5px] font-medium text-[#35423a] mb-1.5">
                Baris Judul Kolom
              </label>
              <select
                id="header-row-select"
                value={headerRowIndex}
                onChange={(e) => setHeaderRowIndex(Number(e.target.value))}
                className="w-full h-10 px-3 text-[13.5px] border border-[var(--border)] bg-white rounded-md focus-visible:outline-2 focus-visible:outline-[var(--excel-green)]"
              >
                <option value={-1}>Tanpa baris judul (langsung data)</option>
                {Array.from({ length: Math.min(activeSheet.rows.length, 15) }, (_, idx) => {
                  const sample = (activeSheet.rows[idx] || [])
                    .map((c) => String(c ?? '').trim())
                    .filter(Boolean)
                    .slice(0, 3)
                    .join(', ');
                  return (
                    <option key={idx} value={idx}>
                      Baris {idx + 1}{sample ? ` (${sample})` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Column mapping selects */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div>
              <label htmlFor="map-customer" className="block text-[12px] font-medium text-[#35423a] mb-1">
                Kolom Pelanggan *
              </label>
              <select
                id="map-customer"
                value={mapping.customerCol}
                onChange={(e) => updateMap('customerCol', e.target.value)}
                className="w-full h-9 px-2.5 text-[13px] border border-[var(--border)] bg-white rounded-md"
              >
                <option value={-1}>— Pilih —</option>
                {columnOptions.map((c) => (
                  <option key={c.index} value={c.index}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="map-date" className="block text-[12px] font-medium text-[#35423a] mb-1">
                Kolom Tgl Faktur *
              </label>
              <select
                id="map-date"
                value={mapping.dateCol}
                onChange={(e) => updateMap('dateCol', e.target.value)}
                className="w-full h-9 px-2.5 text-[13px] border border-[var(--border)] bg-white rounded-md"
              >
                <option value={-1}>— Pilih —</option>
                {columnOptions.map((c) => (
                  <option key={c.index} value={c.index}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="map-invoice" className="block text-[12px] font-medium text-[#35423a] mb-1">
                No. Faktur
              </label>
              <select
                id="map-invoice"
                value={mapping.invoiceNoCol}
                onChange={(e) => updateMap('invoiceNoCol', e.target.value)}
                className="w-full h-9 px-2.5 text-[13px] border border-[var(--border)] bg-white rounded-md"
              >
                <option value={-1}>— Lewati —</option>
                {columnOptions.map((c) => (
                  <option key={c.index} value={c.index}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="map-amount" className="block text-[12px] font-medium text-[#35423a] mb-1">
                Nominal Tagihan *
              </label>
              <select
                id="map-amount"
                value={mapping.amountCol}
                onChange={(e) => updateMap('amountCol', e.target.value)}
                className="w-full h-9 px-2.5 text-[13px] border border-[var(--border)] bg-white rounded-md"
              >
                <option value={-1}>— Pilih —</option>
                {columnOptions.map((c) => (
                  <option key={c.index} value={c.index}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-start gap-2.5 text-[13px] text-[#35423a] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={forwardFill}
                onChange={(e) => setForwardFill(e.target.checked)}
                className="mt-0.5 rounded border-[var(--border)] accent-[var(--excel-green-dark)]"
              />
              <span>
                Lanjutkan nama pelanggan untuk baris kosong di bawahnya (cocok untuk file Excel yang sudah dikelompokkan).
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-[13px] text-[#35423a] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={forwardFillDate}
                onChange={(e) => setForwardFillDate(e.target.checked)}
                className="mt-0.5 rounded border-[var(--border)] accent-[var(--excel-green-dark)]"
              />
              <span>
                Lanjutkan Tgl Faktur untuk baris kosong di bawahnya (jika kolom Tgl Faktur di-merge di Excel).
              </span>
            </label>
          </div>

          {/* Preview */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[13px] font-semibold text-[#17201b]">
                Pratinjau Data Terbaca
              </h3>
              <span className="text-[12.5px] font-mono tabular-nums text-[#4c8719] font-medium">
                {parsedPreview.length} faktur valid
              </span>
            </div>

            {parsedPreview.length === 0 ? (
              <div className="flex items-center gap-2.5 p-4 border border-amber-200 bg-amber-50 text-[13px] text-amber-900">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  Belum ada faktur yang terbaca dengan pilihan kolom ini. Pastikan kolom Tanggal Faktur dan Nominal sudah sesuai.
                </span>
              </div>
            ) : (
              <div className="border border-[var(--border)] overflow-x-auto">
                <table className="w-full border-collapse text-[12.5px]">
                  <thead className="bg-[#f4f6f4] text-[#48564e]">
                    <tr>
                      <th className="text-left px-3 py-2 border-b border-[var(--border)]">Pelanggan</th>
                      <th className="text-left px-3 py-2 border-b border-[var(--border)]">Tanggal</th>
                      <th className="text-left px-3 py-2 border-b border-[var(--border)]">No. Faktur</th>
                      <th className="text-right px-3 py-2 border-b border-[var(--border)]">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e6ebe7]">
                    {parsedPreview.slice(0, 6).map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-1.5 font-medium text-[#17201b]">{item.customer}</td>
                        <td className="px-3 py-1.5 font-mono tabular-nums text-[#35423a]">
                          {formatDateID(item.date)}
                        </td>
                        <td className="px-3 py-1.5 font-mono tabular-nums text-[#35423a]">
                          {item.invoiceNo}
                        </td>
                        <td className="px-3 py-1.5 font-mono tabular-nums text-right text-[#17201b]">
                          {formatRupiah(item.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {parsedPreview.length > 6 && (
                  <p className="px-3 py-1.5 text-[12px] text-[#526058] bg-[#f8faf8] border-t border-[var(--border)]">
                    Menampilkan 6 dari {parsedPreview.length} faktur valid.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-3.5 border-t border-[var(--border)] bg-[#f8faf8]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-[13px] font-medium text-[#35423a] hover:bg-[#e7ece8] rounded-md whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!isMappingComplete || parsedPreview.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-[var(--excel-green-dark)] hover:bg-[#3f7214] disabled:opacity-45 disabled:cursor-not-allowed rounded-md whitespace-nowrap"
          >
            <Check className="w-4 h-4" />
            <span>Terapkan {parsedPreview.length} Faktur</span>
          </button>
        </div>
      </div>
    </div>
  );
};
