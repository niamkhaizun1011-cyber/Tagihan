import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { InvoiceRecord } from '../types/invoice';
import { parseRupiahAmount } from '../utils/invoiceLogic';

interface AddInvoiceModalProps {
  open: boolean;
  editingInvoice: InvoiceRecord | null;
  defaultDate: string;
  existingCustomers: string[];
  onClose: () => void;
  onSave: (data: { id?: string; customer: string; date: string; invoiceNo: string; amount: number }) => void;
}

export const AddInvoiceModal: React.FC<AddInvoiceModalProps> = ({
  open,
  editingInvoice,
  defaultDate,
  existingCustomers,
  onClose,
  onSave,
}) => {
  const [customer, setCustomer] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingInvoice) {
      setCustomer(editingInvoice.customer);
      setDate(editingInvoice.date);
      setInvoiceNo(editingInvoice.invoiceNo);
      setAmountInput(String(editingInvoice.amount));
    } else {
      setCustomer('');
      setDate(defaultDate || '2026-11-30');
      setInvoiceNo('');
      setAmountInput('');
    }
  }, [open, editingInvoice, defaultDate]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCustomer = customer.trim().toUpperCase();
    if (!cleanCustomer) {
      setError('Nama pelanggan wajib diisi.');
      return;
    }
    if (!date) {
      setError('Tanggal faktur wajib diisi.');
      return;
    }
    const parsedAmount = parseRupiahAmount(amountInput);
    if (parsedAmount === null || parsedAmount <= 0) {
      setError('Nominal tagihan harus berupa angka lebih dari 0.');
      return;
    }

    onSave({
      id: editingInvoice?.id,
      customer: cleanCustomer,
      date,
      invoiceNo: invoiceNo.trim() || '-',
      amount: parsedAmount,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-invoice-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white border border-[var(--border)] shadow-xl"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)]">
          <h2 id="add-invoice-title" className="text-[16px] font-semibold text-[#17201b]">
            {editingInvoice ? 'Edit Faktur' : 'Tambah Faktur'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="p-1 text-[#526058] hover:text-[#17201b] rounded"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <p className="p-2.5 text-[13px] bg-red-50 border border-red-200 text-red-800" role="alert">
              {error}
            </p>
          )}

          <div>
            <label htmlFor="inv-customer" className="block text-[12.5px] font-medium text-[#35423a] mb-1">
              Nama Pelanggan
            </label>
            <input
              id="inv-customer"
              list="customer-suggestions"
              type="text"
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
              placeholder="Contoh: BOGO RAYA"
              className="w-full h-10 px-3 text-[13.5px] border border-[var(--border)] rounded-md focus-visible:outline-2 focus-visible:outline-[var(--excel-green)]"
              autoFocus
            />
            <datalist id="customer-suggestions">
              {existingCustomers.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="inv-date" className="block text-[12.5px] font-medium text-[#35423a] mb-1">
                Tanggal Faktur
              </label>
              <input
                id="inv-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 px-3 text-[13px] font-mono border border-[var(--border)] rounded-md focus-visible:outline-2 focus-visible:outline-[var(--excel-green)]"
              />
            </div>

            <div>
              <label htmlFor="inv-number" className="block text-[12.5px] font-medium text-[#35423a] mb-1">
                No. Faktur
              </label>
              <input
                id="inv-number"
                type="text"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                placeholder="018540"
                className="w-full h-10 px-3 text-[13.5px] font-mono border border-[var(--border)] rounded-md focus-visible:outline-2 focus-visible:outline-[var(--excel-green)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="inv-amount" className="block text-[12.5px] font-medium text-[#35423a] mb-1">
              Nominal Tagihan (Rp)
            </label>
            <input
              id="inv-amount"
              type="text"
              inputMode="numeric"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="Contoh: 450000 atau 450.000"
              className="w-full h-10 px-3 text-[13.5px] font-mono tabular-nums border border-[var(--border)] rounded-md focus-visible:outline-2 focus-visible:outline-[var(--excel-green)]"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 px-5 py-3 border-t border-[var(--border)] bg-[#f8faf8]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-[13px] font-medium text-[#35423a] hover:bg-[#e7ece8] rounded-md"
          >
            Batal
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-[13px] font-semibold text-white bg-[var(--excel-green-dark)] hover:bg-[#3f7214] rounded-md"
          >
            Simpan
          </button>
        </div>
      </form>
    </div>
  );
};
