/**
 * Sao lưu / khôi phục dữ liệu quán bằng file (chế độ lưu trên máy, chưa có máy chủ).
 * File JSON gửi qua bảng chia sẻ của máy (Gmail, Zalo, Drive…); khôi phục bằng cách chọn lại file đó.
 */
import { File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { exportBackup, parseBackup, restoreBackup, type BackupFile } from '../../lib/localEngine';
import { markBackedUp } from '../../lib/localStore';
import { backupFileName } from './name';
import { lockBackup, readLockedHeader, unlockBackup, type LockedBackup } from './crypto';
import { vnDay } from '../../lib/time';
import { vi } from '../../i18n/vi';

/**
 * Tạo file sao lưu rồi mở bảng chia sẻ. Có mật khẩu thì khóa file (crypto.ts). Trả về false nếu máy không chia sẻ được.
 * File tạm trong bộ nhớ đệm bị xóa sau khi chia sẻ xong để không nằm lại trên máy.
 */
export async function shareBackup(businessId: string, password = ''): Promise<boolean> {
  const data = exportBackup(businessId);
  const plain = JSON.stringify(data);
  const body = password ? lockBackup(plain, password, { created_at: data.created_at, business_name: data.business_name }) : plain;
  const file = new File(Paths.cache, backupFileName(data.business_name, vnDay()));
  file.create({ overwrite: true, intermediates: true });
  file.write(body);
  if (!(await Sharing.isAvailableAsync())) return false;
  try {
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: vi.local.fileTitle(data.business_name), UTI: 'public.json' });
  } finally {
    // Ứng dụng nhận (Zalo, Gmail…) đã đọc file xong khi bảng chia sẻ đóng
    setTimeout(() => {
      try {
        file.delete();
      } catch {
        /* đã xóa */
      }
    }, 60_000);
  }
  markBackedUp();
  return true;
}

export type Picked = { kind: 'plain'; file: BackupFile } | { kind: 'locked'; header: LockedBackup };

/**
 * Cho chọn file; trả về bản sao lưu đã kiểm tra (hoặc phần ngoài của file có mật khẩu), null nếu bỏ chọn.
 * Ném 'BAD_FILE' nếu không phải file của QuickPOS.
 */
export async function pickBackup(): Promise<Picked | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true, multiple: false });
  if (r.canceled || !r.assets?.[0]) return null;
  const text = await new File(r.assets[0].uri).text();
  const locked = readLockedHeader(text);
  if (locked) return { kind: 'locked', header: locked };
  const f = parseBackup(text);
  if (!f) throw new Error('BAD_FILE');
  return { kind: 'plain', file: f };
}

/** Mở file có mật khẩu. Ném 'BAD_PASSWORD' nếu sai mật khẩu, 'BAD_FILE' nếu nội dung không phải bản sao lưu. */
export function unlockPicked(header: LockedBackup, password: string): BackupFile {
  const plain = unlockBackup(header, password);
  if (plain === null) throw new Error('BAD_PASSWORD');
  const f = parseBackup(plain);
  if (!f) throw new Error('BAD_FILE');
  return f;
}

export function applyBackup(f: BackupFile): string {
  return restoreBackup(f).businessId;
}
