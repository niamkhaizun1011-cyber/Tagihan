import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { CustomerGroup, ExportOptions, InvoiceRecord } from '../types/invoice';
import { computeSummary, formatDateID, formatInvoiceNo, formatNumberID } from '../utils/invoiceLogic';

interface SpreadsheetPreviewProps {
  groups: CustomerGroup[];
  options: ExportOptions;
  onEditInvoice: (invoice: InvoiceRecord) => void;
  onDeleteInvoice: (id: string) => void;
  deleteActionLabel?: string;
}

/**
 * Renders the Excel-faithful grouped invoice sheet matching the user's reference screenshot:
 * - Green banner row across all 5 columns with report date (e.g. 31/12/2026)
 * - Thin spreadsheet gridlines
 * - Customer name displayed ONLY on the first row of each group
 * - Accounting Rupiah layout (Rp aligned left, digits aligned right, tabular numerals)
 * - Group subtotal displayed ONLY on the last row of each group
 * - Configurable blank separator rows between customer groups
 */
export const SpreadsheetPreview: React.FC<SpreadsheetPreviewProps> = ({
  groups,
  options,
  onEditInvoice,
  onDeleteInvoice,
  deleteActionLabel = 'Hapus faktur',
}) => {
  const summary = computeSummary(groups);
  const blankRowArray = Array.from({ length: options.blankRowsBetweenGroups });

  return (
    <div
      className="print-only-sheet w-full overflow-x-auto bg-white border border-[var(--border-grid)]"
      data-testid="spreadsheet-preview"
    >
      <table className="w-full min-w-[680px] border-collapse table-fixed text-[13.5px] leading-[1.35] text-[#111613]">
        <colgroup>
          <col className="w-[24%]" />
          <col className="w-[15%]" />
          <col className="w-[14%]" />
          <col className="w-[21%]" />
          <col className="w-[21%]" />
          <col className="w-[5%] no-print" />
        </colgroup>

        <tbody>
          {/* Row 1: Green Excel banner matching screenshot */}
          {options.bannerDate && (
            <tr>
              <td
                colSpan={6}
                style={{ backgroundColor: options.bannerColor }}
                className="excel-banner-print px-4 py-1.5 text-[14px] font-semibold text-[#111a08] border border-[var(--border-grid)] font-mono tabular-nums"
              >
                {formatDateID(options.bannerDate)}
              </td>
            </tr>
          )}

          {/* Blank row below green banner (exact match to screenshot) */}
          <tr className="h-[26px]" aria-hidden="true">
            <td className="border border-[var(--border-grid)]" />
            <td className="border border-[var(--border-grid)]" />
            <td className="border border-[var(--border-grid)]" />
            <td className="border border-[var(--border-grid)]" />
            <td className="border border-[var(--border-grid)]" />
            <td className="no-print border border-[var(--border-grid)] bg-white" />
          </tr>

          {/* Optional column header row */}
          {options.showColumnHeaders && (
            <tr className="bg-[#f2f4f2] text-[12px] font-semibold text-[#36423b]">
              <th scope="col" className="border border-[var(--border-grid)] px-3 py-2 text-left">
                Pelanggan
              </th>
              <th scope="col" className="border border-[var(--border-grid)] px-3 py-2 text-left">
                Tanggal
              </th>
              <th scope="col" className="border border-[var(--border-grid)] px-3 py-2 text-left">
                No. Faktur
              </th>
              <th scope="col" className="border border-[var(--border-grid)] px-3 py-2 text-right">
                Nominal
              </th>
              <th scope="col" className="border border-[var(--border-grid)] px-3 py-2 text-right">
                Subtotal
              </th>
              <th scope="col" className="no-print border border-[var(--border-grid)] px-1 py-2 text-center">
                <span className="sr-only">Aksi</span>
              </th>
            </tr>
          )}

          {/* Grouped customer rows */}
          {groups.map((group, gIdx) => (
            <React.Fragment key={`${group.customer}-${gIdx}`}>
              {group.invoices.map((inv, iIdx) => {
                const isFirst = iIdx === 0;
                const isLast = iIdx === group.invoices.length - 1;
                return (
                  <tr
                    key={inv.id}
                    data-testid="invoice-row"
                    className="group h-[31px] hover:bg-[#f4f9ef] transition-colors"
                  >
                    <td className="border border-[var(--border-grid)] px-3 py-1 font-medium text-[#111613] truncate">
                      {isFirst ? group.customer : ''}
                    </td>
                    <td className="border border-[var(--border-grid)] px-3 py-1 font-mono tabular-nums text-[#1f2923] whitespace-nowrap">
                      {formatDateID(inv.date)}
                    </td>
                    <td className="border border-[var(--border-grid)] px-3 py-1 font-mono tabular-nums text-[#1f2923] whitespace-nowrap">
                      {formatInvoiceNo(inv.invoiceNo, options.shortInvoiceNo)}
                    </td>
                    <td className="border border-[var(--border-grid)] px-3 py-1 font-mono tabular-nums text-[#111613]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#4a5750] select-none">Rp</span>
                        <span className="whitespace-nowrap">{formatNumberID(inv.amount)}</span>
                      </div>
                    </td>
                    <td
                      className={`border border-[var(--border-grid)] px-3 py-1 font-mono tabular-nums ${
                        isLast ? 'font-semibold text-[#0d1410] bg-[#fafcfa]' : ''
                      }`}
                    >
                      {isLast ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#4a5750] font-normal select-none">Rp</span>
                          <span className="whitespace-nowrap">{formatNumberID(group.subtotal)}</span>
                        </div>
                      ) : null}
                    </td>
                    <td className="no-print border border-[var(--border-grid)] px-1 py-0.5 text-center">
                      <div className="flex items-center justify-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => onEditInvoice(inv)}
                          aria-label={`Edit faktur ${inv.invoiceNo} ${inv.customer}`}
                          title="Edit faktur"
                          className="p-1 text-[#526058] hover:text-[#17201b] hover:bg-[#e5ebe7] rounded focus-visible:outline-2 focus-visible:outline-[var(--excel-green)]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteInvoice(inv.id)}
                          aria-label={`${deleteActionLabel} ${inv.invoiceNo} ${inv.customer}`}
                          title={deleteActionLabel}
                          className="p-1 text-[#526058] hover:text-[#b91c1c] hover:bg-[#fee2e2] rounded focus-visible:outline-2 focus-visible:outline-[#b91c1c]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {/* Blank separator rows between customer groups */}
              {gIdx < groups.length - 1 &&
                blankRowArray.map((_, bIdx) => (
                  <tr key={`gap-${gIdx}-${bIdx}`} className="h-[24px]" aria-hidden="true">
                    <td className="border border-[var(--border-grid)]" />
                    <td className="border border-[var(--border-grid)]" />
                    <td className="border border-[var(--border-grid)]" />
                    <td className="border border-[var(--border-grid)]" />
                    <td className="border border-[var(--border-grid)]" />
                    <td className="no-print border border-[var(--border-grid)]" />
                  </tr>
                ))}
            </React.Fragment>
          ))}

          {/* Optional Grand Total Row */}
          {options.showGrandTotal && groups.length > 0 && (
            <>
              <tr className="h-[18px]" aria-hidden="true">
                <td className="border border-[var(--border-grid)]" />
                <td className="border border-[var(--border-grid)]" />
                <td className="border border-[var(--border-grid)]" />
                <td className="border border-[var(--border-grid)]" />
                <td className="border border-[var(--border-grid)]" />
                <td className="no-print border border-[var(--border-grid)]" />
              </tr>
              <tr className="h-[36px] bg-[#eef6e7] font-semibold text-[#13210b]">
                <td
                  colSpan={2}
                  className="border border-[var(--border-grid)] border-t-2 border-t-[#4c8719] px-3 py-1.5"
                >
                  Total Keseluruhan
                </td>
                <td className="border border-[var(--border-grid)] border-t-2 border-t-[#4c8719] px-3 py-1.5 font-mono tabular-nums text-[12.5px] text-[#355918]">
                  {summary.invoiceCount} faktur
                </td>
                <td className="border border-[var(--border-grid)] border-t-2 border-t-[#4c8719] px-3 py-1.5 text-right text-[12.5px] text-[#355918]">
                  {summary.customerCount} pelanggan
                </td>
                <td className="border border-[var(--border-grid)] border-t-2 border-t-[#4c8719] px-3 py-1.5 font-mono tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-normal text-[#355918] select-none">Rp</span>
                    <span className="whitespace-nowrap">{formatNumberID(summary.grandTotal)}</span>
                  </div>
                </td>
                <td className="no-print border border-[var(--border-grid)] border-t-2 border-t-[#4c8719] bg-[#eef6e7]" />
              </tr>
            </>
          )}
        </tbody>
      </table>
    </div>
  );
};
