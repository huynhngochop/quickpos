import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { attachRowStore, createLocalClient, retryLoad, setSampleMode, storageHealth, type RowStoreAdapter } from '../src/lib/localEngine';

// Kho trên máy đọc lỗi không được làm mất dữ liệu: dòng hỏng bỏ qua, kho lỗi hẳn thì chặn ghi.
test('một dòng hỏng: bỏ qua dòng đó, phần còn lại vẫn nạp', async () => {
  setSampleMode(false);
  mock.timers.enable({ apis: ['setTimeout'] });
  const rows = [
    { t: 'businesses', k: 'b1', n: 0, j: JSON.stringify({ id: 'b1', owner_id: 'u1', business_name: 'Quán A' }) },
    { t: 'business_members', k: '#0', n: 0, j: JSON.stringify({ business_id: 'b1', user_id: 'u1', role: 'OWNER' }) },
    { t: 'orders', k: 'o1', n: 0, j: '{"id":"o1", hỏng' },
    { t: 'orders', k: 'o2', n: 1, j: JSON.stringify({ id: 'o2', business_id: 'b1', total_amount: 5000, sold_at: '2026-11-07T03:00:00Z', payment_status: 'PAID' }) },
  ];
  const rs: RowStoreAdapter = {
    loadRows: () => rows,
    loadMeta: () => JSON.stringify({ v: 1, user: { id: 'u1', phone: '' } }),
    apply() {},
    legacyLoad: () => null,
    legacyClear() {},
  };
  attachRowStore(rs);
  assert.deepEqual(storageHealth(), { failed: false, skipped: 1 });
  const c = createLocalClient();
  const p = c.from('orders').select('*').eq('business_id', 'b1').then((x) => x);
  mock.timers.tick(300);
  const res = await p;
  assert.deepEqual(res.data.map((o: { id: string }) => o.id), ['o2']);
  mock.timers.reset();
});

test('kho lỗi hẳn: không ghi gì xuống máy, mọi lệnh báo lỗi, thử lại được', async () => {
  setSampleMode(false);
  mock.timers.enable({ apis: ['setTimeout'] });
  let broken = true;
  let writes = 0;
  const rs: RowStoreAdapter = {
    loadRows: () => {
      if (broken) throw new Error('database disk image is malformed');
      return [{ t: 'businesses', k: 'b1', n: 0, j: JSON.stringify({ id: 'b1', owner_id: 'u1', business_name: 'Quán A' }) }];
    },
    loadMeta: () => JSON.stringify({ v: 1, user: { id: 'u1', phone: '' } }),
    apply() {
      writes++;
    },
    legacyLoad: () => null,
    legacyClear() {},
  };
  attachRowStore(rs);
  assert.equal(storageHealth().failed, true);
  const c = createLocalClient();
  const p = c.rpc('create_business_v1', { p_business_id: 'b2', p_business_name: 'Quán mới', p_tax_code: '0312345678', p_address: 'HCM' }).then((x) => x);
  mock.timers.tick(300);
  await new Promise((r) => setImmediate(r));
  assert.equal((await p).error?.message, 'QP_STORAGE_FAILED');
  mock.timers.tick(1000);
  assert.equal(writes, 0, 'không được ghi đè kho thật bằng dữ liệu trống');
  broken = false;
  assert.equal(retryLoad(), true);
  assert.equal(storageHealth().failed, false);
  mock.timers.reset();
});
