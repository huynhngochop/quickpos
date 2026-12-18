/**
 * Khóa file sao lưu bằng mật khẩu (tùy chọn). File sao lưu có số liệu bán hàng, sổ nợ, số điện thoại khách quen,
 * tài khoản nhận tiền và thường đi qua Zalo / Gmail: có mật khẩu thì người khác cầm được file cũng không đọc được.
 *
 * Khóa = PBKDF2-HMAC-SHA512(mật khẩu, muối 16 byte ngẫu nhiên), nội dung mã hóa + xác thực bằng nacl.secretbox
 * (XSalsa20-Poly1305). Không thêm thư viện: SHA-512 lấy từ tweetnacl. Sai mật khẩu hoặc file bị sửa → mở không được.
 * Logic thuần, kiểm thử ở tests/backup-crypto.test.ts.
 */
import nacl from 'tweetnacl';
import { fromB64, fromUtf8, toB64, utf8 } from '../../lib/b64';

export const LOCKED_KIND = 'backup-locked';
/** Đủ chậm để đoán mật khẩu tốn công, vẫn dưới vài giây trên điện thoại tầm trung */
export const KDF_ITERATIONS = 10_000;
export const MIN_PASSWORD = 6;

export interface LockedBackup {
  app: 'QuickPOS';
  kind: typeof LOCKED_KIND;
  version: 1;
  created_at: string;
  business_name: string;
  kdf: 'pbkdf2-sha512';
  iter: number;
  salt: string;
  nonce: string;
  box: string;
}

const BLOCK = 128; // khối của SHA-512

function hmacKeyPads(key: Uint8Array): { ipad: Uint8Array; opad: Uint8Array } {
  const k = key.length > BLOCK ? nacl.hash(key) : key;
  const ipad = new Uint8Array(BLOCK).fill(0x36);
  const opad = new Uint8Array(BLOCK).fill(0x5c);
  for (let i = 0; i < k.length; i++) {
    ipad[i] = ipad[i]! ^ k[i]!;
    opad[i] = opad[i]! ^ k[i]!;
  }
  return { ipad, opad };
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}

function hmac(pads: { ipad: Uint8Array; opad: Uint8Array }, msg: Uint8Array): Uint8Array {
  return nacl.hash(concat(pads.opad, nacl.hash(concat(pads.ipad, msg))));
}

/** PBKDF2-HMAC-SHA512 (RFC 8018), lấy `len` byte đầu (≤ 64) */
export function pbkdf2Sha512(password: Uint8Array, salt: Uint8Array, iterations: number, len = 32): Uint8Array {
  if (len > 64) throw new Error('len > 64');
  const pads = hmacKeyPads(password);
  let u = hmac(pads, concat(salt, new Uint8Array([0, 0, 0, 1])));
  const t = u.slice();
  for (let i = 1; i < iterations; i++) {
    u = hmac(pads, u);
    for (let j = 0; j < t.length; j++) t[j] = t[j]! ^ u[j]!;
  }
  return t.slice(0, len);
}

export function lockBackup(plainJson: string, password: string, meta: { created_at: string; business_name: string }): string {
  const salt = nacl.randomBytes(16);
  const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
  const key = pbkdf2Sha512(utf8(password), salt, KDF_ITERATIONS);
  const box = nacl.secretbox(utf8(plainJson), nonce, key);
  const out: LockedBackup = {
    app: 'QuickPOS',
    kind: LOCKED_KIND,
    version: 1,
    created_at: meta.created_at,
    business_name: meta.business_name,
    kdf: 'pbkdf2-sha512',
    iter: KDF_ITERATIONS,
    salt: toB64(salt),
    nonce: toB64(nonce),
    box: toB64(box),
  };
  return JSON.stringify(out);
}

/** File sao lưu có khóa mật khẩu không (đọc được phần ngoài: tên quán, giờ sao lưu) */
export function readLockedHeader(text: string): LockedBackup | null {
  try {
    const f = JSON.parse(text) as LockedBackup;
    if (f?.app !== 'QuickPOS' || f.kind !== LOCKED_KIND || f.version !== 1 || f.kdf !== 'pbkdf2-sha512') return null;
    if (typeof f.salt !== 'string' || typeof f.nonce !== 'string' || typeof f.box !== 'string') return null;
    if (!Number.isInteger(f.iter) || f.iter < 1000 || f.iter > 5_000_000) return null;
    return f;
  } catch {
    return null;
  }
}

/** Mở file đã khóa; sai mật khẩu / file bị sửa → null */
export function unlockBackup(f: LockedBackup, password: string): string | null {
  try {
    const key = pbkdf2Sha512(utf8(password), fromB64(f.salt), f.iter);
    const plain = nacl.secretbox.open(fromB64(f.box), fromB64(f.nonce), key);
    return plain ? fromUtf8(plain) : null;
  } catch {
    return null;
  }
}
