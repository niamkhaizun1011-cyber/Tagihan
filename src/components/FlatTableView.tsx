import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Pencil, Trash2 } from 'lucide-react';
import type { InvoiceRecord } from '../types/invoice';
import { formatDateID, formatInvoiceNo, formatNumberID } from '../utils/invoiceLogic';

interface FlatTableViewProps {
  invoices: InvoiceRecord[];
  excludedInvoiceIds?: string[];
  shortInvoiceNo?: boolean;
  onToggleInvoice?: (id: string) => void;
  onToggleAllVisible?: (ids: string[], checked: boolean) => void;
  onEditInvoice: (invoice: InvoiceRecord) => void;
  onDeleteInvoice: (id: string) => void;
}

type SortKey = 'customer' | 'date' | 'invoiceNo' | 'amount';

export const FlatTableView: React.FC<FlatTableViewProps> = ({
  invoices,
  excludedInvoiceIds = [],
  shortInvoiceNo = true,
  onToggleInvoice,
  onToggleAllVisible,
  onEditInvoice,
  onDeleteInvoice,
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const headerCheckboxRef = useRef<HTMLInputElement>(null);

  const excludedSet = useMemo(() => new Set(excludedInvoiceIds), [excludedInvoiceIds]);
  const showCheckboxes = Boolean(onToggleInvoice && onToggleAllVisible);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'amount' ? 'desc' : 'asc');
    }
  };

  const sorted = useMemo(() => {
    const list = [...invoices];
    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'amount') {
        cmp = a.amount - b.amount;
      } else if (sortKey === 'date') {
        cmp = a.date.localeCompare(b.date) || a.orderIndex - b.orderIndex;
      } else {
        cmp = a[sortKey].localeCompare(b[sortKey], 'id');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [invoices, sortKey, sortDir]);

  const { selectedCount, totalAmount } = useMemo(() => {
    let count = 0;
    let sum = 0;
    for (const inv of sorted) {
      if (!excludedSet.has(inv.id)) {
        count += 1;
        sum += inv.amount;
      }
    }
    return { selectedCount: count, totalAmount: sum };
  }, [sorted, excludedSet]);

  const allChecked = sorted.length > 0 && selectedCount === sorted.length;
  const someChecked = selectedCount > 0 && selectedCount < sorted.length;

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = someChecked;
    }
  }, [someChecked]);

  const renderSortHeader = (label: string, key: SortKey, align: 'left' | 'right' = 'left') => {
    const active = sortKey === key;
    return (
      <th
        scope="col"
        className={`border-b border-[var(--border)] px-3.5 py-2.5 text-[12px] font-semibold text-[#3f4c45] ${
          align === 'right' ? 'text-right' : 'text-left'
        }`}
      >
        <button
          type="button"
          onClick={() => toggleSort(key)}
          className={`inline-flex items-center gap-1.5 hover:text-[#17201b] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--excel-green)] rounded ${
            active ? 'text-[#17201b]' : ''
          }`}
        >
          <span>{label}</span>
          <ArrowUpDown className={`w-3.5 h-3.5 ${active ? 'text-[var(--excel-green-dark)]' : 'opacity-40'}`} />
        </button>
      </th>
    );
  };

  return (
    <div className="w-full overflow-x-auto bg-white border border-[var(--border)]">
      <table className="w-full min-w-[680px] border-collapse text-[13.5px]">
        <thead className="bg-[#f5f7f5]">
          <tr>
            {showCheckboxes && (
              <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-center w-10">
                <input
                  ref={headerCheckboxRef}
                  type="checkbox"
                  checked={allChecked}
                  onChange={() => {
                    onToggleAllVisible?.(
                      sorted.map((i) => i.id),
                      !allChecked
                    );
                  }}
                  aria-label="Pilih atau kosongkan semua faktur yang tampil"
                  className="w-4 h-4 rounded border-[var(--border)] accent-[var(--excel-green-dark)] cursor-pointer"
                />
              </th>
            )}
            <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-left text-[12px] font-semibold text-[#526058] w-12">
              No
            </th>
            {renderSortHeader('Pelanggan', 'customer', 'left')}
            {renderSortHeader('Tanggal Faktur', 'date', 'left')}
            {renderSortHeader('No. Faktur', 'invoiceNo', 'left')}
            {renderSortHeader('Nominal', 'amount', 'right')}
            <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-right text-[12px] font-semibold text-[#526058] w-24">
              Aksi
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e6ebe7]">
          {sorted.map((inv, idx) => {
            const isChecked = !excludedSet.has(inv.id);
            const displayNo = formatInvoiceNo(inv.invoiceNo, shortInvoiceNo);
            return (
              <tr
                key={inv.id}
                className={`transition-colors h-[38px] ${
                  isChecked
                    ? 'hover:bg-[#f4f9ef]'
                    : 'bg-[#f8f9f8] text-[#7a867f] hover:bg-[#f0f3f1]'
                }`}
              >
                {showCheckboxes && (
                  <td className="px-3 py-1.5 text-center">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => onToggleInvoice?.(inv.id)}
                      aria-label={`Pilih faktur ${displayNo} ${inv.customer}`}
                      className="w-4 h-4 rounded border-[var(--border)] accent-[var(--excel-green-dark)] cursor-pointer"
                    />
                  </td>
                )}
                <td className="px-3 py-1.5 font-mono tabular-nums text-[12px] text-[#68756d]">
                  {idx + 1}
                </td>
                <td className={`px-3.5 py-1.5 ${isChecked ? 'font-medium text-[#17201b]' : 'font-normal text-[#7a867f]'}`}>
                  {inv.customer}
                </td>
                <td className={`px-3.5 py-1.5 font-mono tabular-nums whitespace-nowrap ${isChecked ? 'text-[#2c3831]' : 'text-[#7a867f]'}`}>
                  {formatDateID(inv.date)}
                </td>
                <td className={`px-3.5 py-1.5 font-mono tabular-nums whitespace-nowrap ${isChecked ? 'text-[#2c3831]' : 'text-[#7a867f]'}`}>
                  {displayNo}
                </td>
                <td className={`px-3.5 py-1.5 font-mono tabular-nums text-right whitespace-nowrap ${isChecked ? 'text-[#17201b]' : 'text-[#7a867f] line-through decoration-[#a9b3ac]'}`}>
                  Rp {formatNumberID(inv.amount)}
                </td>
                <td className="px-3 py-1.5 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEditInvoice(inv)}
                      aria-label={`Edit faktur ${displayNo} ${inv.customer}`}
                      className="p-1.5 text-[#526058] hover:text-[#17201b] hover:bg-[#e5ebe7] rounded"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteInvoice(inv.id)}
                      aria-label={`Hapus faktur ${displayNo} ${inv.customer}`}
                      className="p-1.5 text-[#526058] hover:text-[#b91c1c] hover:bg-[#fee2e2] rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="bg-[#eef6e7] border-t border-[#4c8719]">
          <tr className="h-[40px] font-semibold text-[#13210b]">
            <td colSpan={showCheckboxes ? 5 : 4} className="px-3.5 py-2">
              {showCheckboxes && selectedCount !== sorted.length
                ? `Total dipilih (${selectedCount} dari ${sorted.length} faktur)`
                : `Total (${selectedCount} faktur)`}
            </td>
            <td className="px-3.5 py-2 font-mono tabular-nums text-right whitespace-nowrap">
              Rp {formatNumberID(totalAmount)}
            </td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
};
