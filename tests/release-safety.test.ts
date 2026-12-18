import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { attachStorage, createLocalClient, isSampleMode, setSampleMode } from '../src/lib/localEngine';

// Bản phát hành (lưu trên máy): không dữ liệu mẫu khi thiếu biến, vào không cần số điện thoại,
// không cấp hóa đơn mẫu, chủ quán đối soát được đơn chuyển khoản xác nhận tay.

test('chỉ EXPO_PUBLIC_DEMO_SAMPLE=1 mới bật dữ liệu mẫu (thiếu biến / "0" = bản thật)', () => {
  // Máy tính: thiếu biến; CI build-apps: "0". Cả hai phải là bản thật
  assert.notEqual(process.env.EXPO_PUBLIC_DEMO_SAMPLE, '1');
  assert.equal(isSampleMode(), false);
});

test('vào không cần số điện thoại, đối soát chuyển khoản, chặn hóa đơn mẫu', async () => {
  setSampleMode(false);
  mock.timers.enable({ apis: ['setTimeout'] });
  let saved: string | null = null;
  attachStorage({ load: () => saved, save: (j) => (saved = j) });
  const c = createLocalClient() as ReturnType<typeof createLocalClient> & {
    auth: { signInLocal: () => Promise<{ data: { user: { id: string } | null } }> };
  };
  const tick = async (ms = 300) => {
    mock.timers.tick(ms);
    await new Promise((r) => setImmediate(r));
  };
  const rpc = async (name: string, args: Record<string, unknown> = {}) => {
    const p = c.rpc(name, args).then((x) => x);
    await tick(260);
    return p;
  };

  // Máy mới: một chủ quán cố định của máy
  const first = await c.auth.signInLocal();
  assert.equal(first.data.user?.id, 'local-owner');
  await rpc('create_business_v1', { p_business_id: 'b1', p_business_name: 'Quán A', p_tax_code: '0312345678', p_address: 'HCM' });
  await rpc('set_local_payment_account_v1', { p_business_id: 'b1', p_bank_bin: '970436', p_account_no: '0071000123456', p_account_name: 'A' });

  // Đăng xuất rồi vào lại: đúng chủ quán cũ, thấy lại quán
  await c.auth.signOut();
  const again = await c.auth.signInLocal();
  assert.equal(again.data.user?.id, 'local-owner');
  assert.equal((await c.from('businesses').select('*').eq('id', 'b1')).data.length, 1);

  // Hai đơn chuyển khoản xác nhận tay → hiện trong đối soát, đếm 2
  for (const id of ['t1', 't2']) {
    await rpc('create_order_v1', { p_order_id: id, p_business_id: 'b1', p_items: [{ name: 'Bán hàng', quantity: 1, unit_price: 25000 }] });
    await rpc('confirm_transfer_manually_v1', { p_order_id: id });
  }
  const order = (await c.from('orders').select('*').eq('id', 't1')).data[0];
  assert.equal(order.payment_method, 'VIETQR');
  const day = (await rpc('list_manual_transfers_v1', { p_business_id: 'b1', p_day: localDay(order.sold_at) })).data;
  assert.equal(day.length, 2);
  assert.ok(day.every((r: { confirmed_by_owner: boolean; reconciled_at: unknown }) => r.confirmed_by_owner && !r.reconciled_at));
  assert.equal((await rpc('count_unreconciled_transfers_v1', { p_business_id: 'b1' })).data, 2);

  // Chủ quán bấm "Đã khớp" một đơn → còn 1
  const marked = await rpc('mark_transfer_reconciled_v1', { p_order_id: 't1' });
  assert.equal(marked.error, null);
  assert.equal((await rpc('count_unreconciled_transfers_v1', { p_business_id: 'b1' })).data, 1);
  // Đơn tiền mặt không có gì để đối soát
  await rpc('create_cash_sale_v1', { p_order_id: 'c1', p_business_id: 'b1', p_items: [{ name: 'Bán hàng', quantity: 1, unit_price: 5000 }] });
  assert.equal((await rpc('mark_transfer_reconciled_v1', { p_order_id: 'c1' })).error?.message, 'QP_ORDER_NOT_CONFIRMABLE');

  // Hóa đơn mẫu ("DEMO") không phát hành được ở bản thật dù đã chọn nhà cung cấp DEMO
  await rpc('update_invoice_settings_v1', { p_business_id: 'b1', p_provider: 'DEMO', p_form_no: '2', p_symbol: 'C26TAA' });
  const inv = await rpc('create_invoice_from_order_v1', { p_order_id: 't2' });
  assert.equal(inv.error, null);
  const issued = await c.functions.invoke('issue-einvoice', { body: { invoice_id: inv.data.id } });
  assert.equal(issued.error?.message, 'QP_EINVOICE_PROVIDER_NOT_READY');
  mock.timers.reset();
});

function localDay(iso: string): string {
  // Ngày theo giờ Việt Nam (UTC+7)
  return new Date(Date.parse(iso) + 7 * 3_600_000).toISOString().slice(0, 10);
}
