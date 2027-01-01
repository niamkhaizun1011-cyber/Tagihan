import React, { useEffect, useMemo, useState } from 'react';
import { Search, X, Check } from 'lucide-react';
import type { InvoiceRecord } from '../types/invoice';
import { formatDateID, formatInvoiceNo, formatRupiah } from '../utils/invoiceLogic';

interface SelectInvoicesModalProps {
  open: boolean;
  /** All invoices currently matching the active date range and selected pharmacies */
  candidateInvoices: InvoiceRecord[];
  excludedInvoiceIds: string[];
  shortInvoiceNo?: boolean;
  onClose: () => void;
  onApply: (nextExcludedIds: string[]) => void;
}

/**
 * Allows checking/unchecking multiple invoices inside the active date range & apotek filter,
 * including pasting multiple invoice numbers separated by comma/space/newline.
 */
export const SelectInvoicesModal: React.FC<SelectInvoicesModalProps> = ({
  open,
  candidateInvoices,
  excludedInvoiceIds,
  shortInvoiceNo = true,
  onClose,
  onApply,
}) => {
  const [draftExcluded, setDraftExcluded] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    setDraftExcluded(new Set(excludedInvoiceIds));
    setQuery('');
  }, [open, excludedInvoiceIds]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const filteredCandidates = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return candidateInvoices;
    const tokens = /[,;\n\s]/.test(trimmed)
      ? trimmed.split(/[,;\n\s]+/).map((t) => t.trim()).filter(Boolean)
      : [trimmed];
    return candidateInvoices.filter((inv) => {
      const shortNo = formatInvoiceNo(inv.invoiceNo, true).toLowerCase();
      const hay = `${inv.customer} ${inv.invoiceNo} ${shortNo} ${formatDateID(inv.date)}`.toLowerCase();
      return tokens.some((tok) => hay.includes(tok));
    });
  }, [candidateInvoices, query]);

  const selectedSummary = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const inv of candidateInvoices) {
      if (!draftExcluded.has(inv.id)) {
        count++;
        total += inv.amount;
      }
    }
    return { count, total };
  }, [candidateInvoices, draftExcluded]);

  if (!open) return null;

  const toggleInvoice = (id: string) => {
    setDraftExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setDraftExcluded((prev) => {
      const next = new Set(prev);
      for (const inv of filteredCandidates) {
        next.delete(inv.id);
      }
      return next;
    });
  };

  const clearAllVisible = () => {
    setDraftExcluded((prev) => {
      const next = new Set(prev);
      for (const inv of filteredCandidates) {
        next.add(inv.id);
      }
      return next;
    });
  };

  const selectOnlyMatching = () => {
    const matchedIds = new Set(filteredCandidates.map((i) => i.id));
    setDraftExcluded((prev) => {
      const next = new Set(prev);
      for (const inv of candidateInvoices) {
        if (matchedIds.has(inv.id)) next.delete(inv.id);
        else next.add(inv.id);
      }
      return next;
    });
  };

  const handleConfirm = () => {
    onApply(Array.from(draftExcluded));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="select-invoices-title"
    >
      <div className="w-full max-w-3xl bg-white border border-[var(--border)] shadow-xl max-h-[88vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[var(--border)]">
          <div>
            <h2 id="select-invoices-title" className="text-[16.5px] font-semibold text-[#17201b]">
              Pilih Beberapa Faktur
            </h2>
            <p className="text-[12.5px] text-[#526058] mt-0.5 font-mono tabular-nums">
              {selectedSummary.count} dari {candidateInvoices.length} faktur dipilih · {formatRupiah(selectedSummary.total)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog pilih faktur"
            className="p-1.5 text-[#526058] hover:text-[#17201b] hover:bg-[#eef2ef] rounded cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Bulk Actions */}
        <div className="px-5 py-3.5 border-b border-[var(--border)] bg-[#f8faf8] space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6d7a72] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari atau tempel beberapa no. faktur (mis: 017705, 018533, 017995)"
              aria-label="Cari beberapa nomor faktur"
              className="w-full h-9 pl-9 pr-3 text-[13px] border border-[var(--border)] bg-white rounded-md focus:outline-none focus:border-[var(--excel-green-dark)] focus:ring-2 focus:ring-[var(--excel-green)]/20"
              autoFocus
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={selectAllVisible}
                className="px-2.5 py-1 font-medium text-[#17201b] bg-white border border-[var(--border)] hover:bg-[#eef6e7] rounded-md cursor-pointer whitespace-nowrap"
              >
                Pilih semua{query.trim() ? ' hasil' : ''}
              </button>
              <button
                type="button"
                onClick={clearAllVisible}
                className="px-2.5 py-1 font-medium text-[#435048] bg-white border border-[var(--border)] hover:bg-[#f2f4f2] rounded-md cursor-pointer whitespace-nowrap"
              >
                Kosongkan{query.trim() ? ' hasil' : ''}
              </button>
              {query.trim() && filteredCandidates.length > 0 && (
                <button
                  type="button"
                  onClick={selectOnlyMatching}
                  className="px-2.5 py-1 font-medium text-[#284b0d] bg-[var(--excel-green-soft)] border border-[#8dc25f] hover:bg-[#e1f1d3] rounded-md cursor-pointer whitespace-nowrap"
                >
                  Hanya centang {filteredCandidates.length} hasil ini
                </button>
              )}
            </div>
            <span className="text-[#526058] font-mono tabular-nums">
              Menampilkan {filteredCandidates.length} faktur
            </span>
          </div>
        </div>

        {/* Invoice Checkbox List */}
        <div className="flex-1 overflow-y-auto">
          {filteredCandidates.length === 0 ? (
            <div className="px-5 py-12 text-center text-[13.5px] text-[#526058]">
              Tidak ada faktur yang cocok dengan pencarian tersebut.
            </div>
          ) : (
            <table className="w-full border-collapse text-[13px]">
              <thead className="sticky top-0 bg-[#f2f5f2] text-[12px] text-[#435048] border-b border-[var(--border)]">
                <tr>
                  <th className="w-10 px-3 py-2 text-center">
                    <span className="sr-only">Pilih</span>
                  </th>
                  <th className="px-3 py-2 text-left font-semibold">Apotek / Pelanggan</th>
                  <th className="px-3 py-2 text-left font-semibold">Tgl Faktur</th>
                  <th className="px-3 py-2 text-left font-semibold">No. Faktur</th>
                  <th className="px-4 py-2 text-right font-semibold">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6ebe7]">
                {filteredCandidates.map((inv) => {
                  const checked = !draftExcluded.has(inv.id);
                  return (
                    <tr
                      key={inv.id}
                      onClick={() => toggleInvoice(inv.id)}
                      className={`cursor-pointer transition-colors ${
                        checked ? 'bg-white hover:bg-[#f4f9ef]' : 'bg-[#f8f9f8] text-[#7a867f] hover:bg-[#f1f3f1]'
                      }`}
                    >
                      <td className="px-3 py-2 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleInvoice(inv.id)}
                          aria-label={`Pilih faktur ${formatInvoiceNo(inv.invoiceNo, shortInvoiceNo)} ${inv.customer}`}
                          className="w-4 h-4 rounded border-[var(--border)] accent-[var(--excel-green-dark)] cursor-pointer"
                        />
                      </td>
                      <td className={`px-3 py-2 ${checked ? 'font-medium text-[#17201b]' : ''}`}>
                        {inv.customer}
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                        {formatDateID(inv.date)}
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                        {formatInvoiceNo(inv.invoiceNo, shortInvoiceNo)}
                      </td>
                      <td className="px-4 py-2 font-mono tabular-nums text-right whitespace-nowrap">
                        {formatRupiah(inv.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-[var(--border)] bg-[#f8faf8]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-[13px] font-medium text-[#35423a] hover:bg-[#e7ece8] rounded-md cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-[var(--excel-green-dark)] hover:bg-[#3f7214] rounded-md cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Terapkan ({selectedSummary.count} faktur)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
