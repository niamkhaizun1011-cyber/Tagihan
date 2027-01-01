import type { InvoiceRecord } from '../types/invoice';

/**
 * Deterministic sample invoice dataset.
 * All 17 entries dated 2026-11-30 match the user's attached Excel screenshot exactly
 * (6 outlets, Rp 17.058.546 total). Extra entries on nearby dates let users test
 * date range filtering immediately before uploading their own Excel file.
 */
export const SAMPLE_INVOICES: InvoiceRecord[] = [
  // Earlier dates (filtered out by default 30/11/2026 range)
  { id: 's-pre-1', customer: 'BOGO RAYA', date: '2026-11-26', invoiceNo: '017512', amount: 645000, orderIndex: 0 },
  { id: 's-pre-2', customer: 'MITRA SEHAT', date: '2026-11-27', invoiceNo: '017588', amount: 1120500, orderIndex: 1 },
  { id: 's-pre-3', customer: 'JAPAH RAYA', date: '2026-11-28', invoiceNo: '017640', amount: 785200, orderIndex: 2 },

  // Exact invoices from the attached Excel screenshot (30/11/2026)
  { id: 's-1', customer: 'BOGO RAYA', date: '2026-11-30', invoiceNo: '017705', amount: 200466, orderIndex: 3 },
  { id: 's-2', customer: 'BOGO RAYA', date: '2026-11-30', invoiceNo: '017707', amount: 437899, orderIndex: 4 },
  { id: 's-3', customer: 'BOGO RAYA', date: '2026-11-30', invoiceNo: '017721', amount: 926487, orderIndex: 5 },
  { id: 's-4', customer: 'BOGO RAYA', date: '2026-11-30', invoiceNo: '017724', amount: 1619748, orderIndex: 6 },
  { id: 's-5', customer: 'BOGO RAYA', date: '2026-11-30', invoiceNo: '018535', amount: 429761, orderIndex: 7 },

  { id: 's-6', customer: 'JATI RAYA', date: '2026-11-30', invoiceNo: '018533', amount: 391684, orderIndex: 8 },

  { id: 's-7', customer: 'JAPAH RAYA', date: '2026-11-30', invoiceNo: '017886', amount: 1388990, orderIndex: 9 },
  { id: 's-8', customer: 'JAPAH RAYA', date: '2026-11-30', invoiceNo: '018531', amount: 604358, orderIndex: 10 },

  { id: 's-9', customer: 'RAYA AP', date: '2026-11-30', invoiceNo: '018032', amount: 2409020, orderIndex: 11 },
  { id: 's-10', customer: 'RAYA AP', date: '2026-11-30', invoiceNo: '018378', amount: 847818, orderIndex: 12 },
  { id: 's-11', customer: 'RAYA AP', date: '2026-11-30', invoiceNo: '018534', amount: 268265, orderIndex: 13 },

  { id: 's-12', customer: 'SURYA MEDIKA', date: '2026-11-30', invoiceNo: '017995', amount: 1385938, orderIndex: 14 },
  { id: 's-13', customer: 'SURYA MEDIKA', date: '2026-11-30', invoiceNo: '017998', amount: 1583971, orderIndex: 15 },
  { id: 's-14', customer: 'SURYA MEDIKA', date: '2026-11-30', invoiceNo: '018355', amount: 743141, orderIndex: 16 },
  { id: 's-15', customer: 'SURYA MEDIKA', date: '2026-11-30', invoiceNo: '018512', amount: 682865, orderIndex: 17 },

  { id: 's-16', customer: 'SARAS AP', date: '2026-11-30', invoiceNo: '018425', amount: 2468336, orderIndex: 18 },
  { id: 's-17', customer: 'SARAS AP', date: '2026-11-30', invoiceNo: '018427', amount: 669799, orderIndex: 19 },

  // Later dates (filtered out by default 30/11/2026 range)
  { id: 's-post-1', customer: 'SURYA MEDIKA', date: '2026-12-02', invoiceNo: '018604', amount: 912400, orderIndex: 20 },
  { id: 's-post-2', customer: 'BINTANG FARMA', date: '2026-12-03', invoiceNo: '018621', amount: 1480000, orderIndex: 21 },
  { id: 's-post-3', customer: 'SARAS AP', date: '2026-12-05', invoiceNo: '018677', amount: 534250, orderIndex: 22 },
];

export const DEFAULT_BANNER_DATE = '2026-12-31';
export const DEFAULT_FILTER_START = '2026-11-30';
export const DEFAULT_FILTER_END = '2026-11-30';
