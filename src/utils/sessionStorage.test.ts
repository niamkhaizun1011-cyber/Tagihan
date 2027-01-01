import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY,
  clampTableZoom,
  clearLastSession,
  formatSavedTimeID,
  loadLastSession,
  saveLastSession,
  type StorageLike,
} from './sessionStorage';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, val) => {
      map.set(key, val);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('saveLastSession and loadLastSession round-trip full state cleanly', () => {
  const storage = createMemoryStorage();
  const saveResult = saveLastSession(
    {
      invoices: [
        { id: '1', customer: 'BOGO RAYA', date: '2026-11-30', invoiceNo: '017705', amount: 200466, orderIndex: 0 },
      ],
      sourceLabel: 'tagihan-nov.xlsx (Sheet1)',
      isUsingSample: false,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      search: 'BOGO',
      selectedCustomers: ['BOGO RAYA'],
      excludedInvoiceIds: ['99'],
      cartInvoices: [
        { id: 'c1', customer: 'JAPAH RAYA', date: '2026-11-30', invoiceNo: '018531', amount: 604358, orderIndex: 0 },
      ],
      sortOrder: 'amount-desc',
      viewMode: 'cart',
      tableZoom: 120,
      options: {
        bannerDate: '2027-01-15',
        showGrandTotal: true,
        blankRowsBetweenGroups: 2,
        showColumnHeaders: true,
        bannerColor: '#0284c7',
      },
    },
    storage,
    '2026-12-31T13:30:00.000Z'
  );

  assert.equal(saveResult.ok, true);

  const loaded = loadLastSession(storage);
  assert.ok(loaded);
  assert.equal(loaded.savedAt, '2026-12-31T13:30:00.000Z');
  assert.equal(loaded.sourceLabel, 'tagihan-nov.xlsx (Sheet1)');
  assert.equal(loaded.isUsingSample, false);
  assert.equal(loaded.invoices.length, 1);
  assert.equal(loaded.invoices[0].amount, 200466);
  assert.equal(loaded.search, 'BOGO');
  assert.deepEqual(loaded.selectedCustomers, ['BOGO RAYA']);
  assert.deepEqual(loaded.excludedInvoiceIds, ['99']);
  assert.equal(loaded.cartInvoices?.length, 1);
  assert.equal(loaded.cartInvoices?.[0].invoiceNo, '018531');
  assert.equal(loaded.sortOrder, 'amount-desc');
  assert.equal(loaded.viewMode, 'cart');
  assert.equal(loaded.tableZoom, 120);
  assert.equal(loaded.options.bannerDate, '2027-01-15');
  assert.equal(loaded.options.showGrandTotal, true);
  assert.equal(loaded.options.blankRowsBetweenGroups, 2);
  assert.equal(loaded.options.bannerColor, '#0284c7');
});

test('loadLastSession safely rejects corrupted JSON or wrong schema version', () => {
  const storage = createMemoryStorage();
  storage.setItem(STORAGE_KEY, '{not-valid-json');
  assert.equal(loadLastSession(storage), null);

  storage.setItem(STORAGE_KEY, JSON.stringify({ version: 99, invoices: [] }));
  assert.equal(loadLastSession(storage), null);
});

test('saveLastSession handles QuotaExceededError gracefully', () => {
  const fullStorage: StorageLike = {
    getItem: () => null,
    setItem: () => {
      const err = new Error('Quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    },
    removeItem: () => {},
  };

  const result = saveLastSession(
    {
      invoices: [],
      sourceLabel: 'large.xlsx',
      isUsingSample: false,
      startDate: '',
      endDate: '',
      search: '',
      sortOrder: 'original',
      viewMode: 'grouped',
      options: {
        bannerDate: '2026-12-31',
        showGrandTotal: false,
        blankRowsBetweenGroups: 1,
        showColumnHeaders: false,
        bannerColor: '#61a824',
      },
    },
    fullStorage
  );

  assert.equal(result.ok, false);
  assert.match(result.error, /terlalu besar/i);
});

test('clearLastSession removes stored data', () => {
  const storage = createMemoryStorage();
  saveLastSession(
    {
      invoices: [],
      sourceLabel: 'test.xlsx',
      isUsingSample: false,
      startDate: '',
      endDate: '',
      search: '',
      sortOrder: 'original',
      viewMode: 'grouped',
      options: {
        bannerDate: '2026-12-31',
        showGrandTotal: false,
        blankRowsBetweenGroups: 1,
        showColumnHeaders: false,
        bannerColor: '#61a824',
      },
    },
    storage
  );
  assert.ok(loadLastSession(storage));
  clearLastSession(storage);
  assert.equal(loadLastSession(storage), null);
});

test('formatSavedTimeID formats valid ISO timestamp and handles empty string', () => {
  assert.equal(formatSavedTimeID(''), '');
  assert.equal(formatSavedTimeID('not-a-date'), '');
  const formatted = formatSavedTimeID('2026-12-31T13:30:00.000Z');
  assert.match(formatted, /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
});

test('clampTableZoom bounds values between 50 and 150 and defaults invalid inputs to 100', () => {
  assert.equal(clampTableZoom(undefined), 100);
  assert.equal(clampTableZoom('bad'), 100);
  assert.equal(clampTableZoom(20), 50);
  assert.equal(clampTableZoom(250), 150);
  assert.equal(clampTableZoom(114.6), 115);
  assert.equal(clampTableZoom(80), 80);
});
