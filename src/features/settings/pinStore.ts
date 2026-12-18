/** Lưu mã PIN chủ quán (đã băm) và bộ đếm nhập sai trong SecureStore. */
import * as Crypto from 'expo-crypto';
import * as SecureStore from '../../lib/secureStore';
import { checkPin, initialGuard, makePinRecord, type PinCheck, type PinGuardState, type PinRecord } from './pinLogic';

const PIN_KEY = 'quickpos.owner_pin';
const GUARD_KEY = 'quickpos.owner_pin_guard';

const sha256 = (s: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, s);

async function readJson<T>(key: string): Promise<T | null> {
  const raw = await SecureStore.getItem(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

export async function hasOwnerPin(): Promise<boolean> {
  return (await SecureStore.getItem(PIN_KEY)) !== null;
}

export async function saveOwnerPin(pin: string): Promise<void> {
  const record = await makePinRecord(pin, Crypto.randomUUID(), sha256);
  await SecureStore.setItem(PIN_KEY, JSON.stringify(record));
  await SecureStore.setItem(GUARD_KEY, JSON.stringify(initialGuard));
}

/**
 * Khóa nhập sai tính thêm theo đồng hồ đơn điệu trong phiên (performance.now không đổi khi chỉnh giờ máy):
 * vặn giờ điện thoại tới trước không mở khóa sớm được. Tắt hẳn app thì còn khóa theo giờ đã lưu.
 */
let sessionLock: { untilMono: number } | null = null;
const mono = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : 0);

export async function verifyOwnerPin(pin: string): Promise<PinCheck> {
  const record = await readJson<PinRecord>(PIN_KEY);
  if (!record) return { ok: true, guard: initialGuard };   // chưa đặt PIN (máy thu ngân) — màn gọi tự xử lý
  const guard = (await readJson<PinGuardState>(GUARD_KEY)) ?? initialGuard;
  if (sessionLock && mono() < sessionLock.untilMono) {
    return { ok: false, reason: 'locked', retryInSec: Math.ceil((sessionLock.untilMono - mono()) / 1000), guard };
  }
  const r = await checkPin(pin, record, guard, sha256, Date.now());
  if (!r.ok && r.reason === 'locked') sessionLock = { untilMono: mono() + r.retryInSec * 1000 };
  else if (r.ok) sessionLock = null;
  await SecureStore.setItem(GUARD_KEY, JSON.stringify(r.guard));
  return r;
}

export async function clearOwnerPin(): Promise<void> {
  await SecureStore.deleteItem(PIN_KEY);
  await SecureStore.deleteItem(GUARD_KEY);
}
