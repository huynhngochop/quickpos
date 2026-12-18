import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ENV } from '../../lib/env';
import { countUnreconciledTransfers, listManualTransfers, markTransferReconciled } from './api';

export function useManualTransfers(businessId: string, day: string) {
  return useQuery({ queryKey: ['manual-transfers', businessId, day], queryFn: () => listManualTransfers(businessId, day) });
}

/** Chỉ bản lưu trên máy, chỉ người quản lý (đếm trả 0 cho thu ngân) */
export function useUnreconciledCount(businessId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['manual-transfers-count', businessId],
    queryFn: () => countUnreconciledTransfers(businessId),
    enabled: ENV.localOnly && enabled && !!businessId,
  });
}

export function useMarkReconciled(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => markTransferReconciled(orderId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['manual-transfers', businessId] });
      void qc.invalidateQueries({ queryKey: ['manual-transfers-count', businessId] });
    },
  });
}
