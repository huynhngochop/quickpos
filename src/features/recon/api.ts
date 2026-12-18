/**
 * Đối soát chuyển khoản (bản lưu trên máy): chủ quán / quản lý đối chiếu các đơn chuyển khoản được xác nhận bằng tay
 * ("Tôi đã thấy tiền về") với app ngân hàng. Bản có máy chủ dùng mục "Tiền cần xem lại" (webhook ngân hàng).
 */
import { supabase } from '../../lib/supabase';
import { callWithRetry, unwrap } from '../../lib/retry';

export interface ManualTransfer {
  id: string;
  order_code: string;
  total_amount: number;
  sold_at: string;
  manual_confirmed_at: string;
  confirmed_by_owner: boolean;
  confirmed_by_name: string | null;
  reconciled_at: string | null;
}

export async function listManualTransfers(businessId: string, day: string): Promise<ManualTransfer[]> {
  return callWithRetry(async (signal) =>
    unwrap(await supabase.rpc('list_manual_transfers_v1', { p_business_id: businessId, p_day: day }).abortSignal(signal)) as ManualTransfer[],
  );
}

export async function countUnreconciledTransfers(businessId: string, days = 7): Promise<number> {
  return callWithRetry(async (signal) =>
    Number(unwrap(await supabase.rpc('count_unreconciled_transfers_v1', { p_business_id: businessId, p_days: days }).abortSignal(signal)) ?? 0),
  );
}

export async function markTransferReconciled(orderId: string): Promise<void> {
  unwrap(await supabase.rpc('mark_transfer_reconciled_v1', { p_order_id: orderId }));
}
