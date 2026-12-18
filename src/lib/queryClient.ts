import { QueryClient } from '@tanstack/react-query';
import { toAppError } from './errors';
import { ENV } from './env';

/**
 * Bản lưu trên máy (cả máy nhân viên nối máy chủ quán qua Wi‑Fi) KHÔNG cần Internet: mọi lệnh chạy ngay cả khi máy báo
 * mất mạng. Để mặc định 'online' thì TanStack Query treo lệnh (nút quay mãi) khi điện thoại không có Internet.
 */
const networkMode = ENV.localOnly ? ('always' as const) : ('online' as const);

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Thử lại do lớp callWithRetry lo (đúng nhịp 1 s, 3 s, 9 s); ở đây chỉ thử thêm lỗi mạng một lần
      retry: (count, err) => count < 1 && toAppError(err).retryable,
      staleTime: 15_000,
      gcTime: 10 * 60_000,
      refetchOnReconnect: true,
      networkMode,
    },
    mutations: { retry: false, networkMode },
  },
});
