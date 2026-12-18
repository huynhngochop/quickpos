import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pbkdf2Sync } from 'node:crypto';
import { lockBackup, pbkdf2Sha512, readLockedHeader, unlockBackup } from '../src/features/backup/crypto';

test('PBKDF2-HMAC-SHA512 khớp với node:crypto', () => {
  const pw = new TextEncoder().encode('mật khẩu quán');
  const salt = new TextEncoder().encode('muối-16-byte!!!!');
  for (const iter of [1, 2, 1000]) {
    const ours = Buffer.from(pbkdf2Sha512(pw, salt, iter, 32)).toString('hex');
    const ref = pbkdf2Sync(Buffer.from(pw), Buffer.from(salt), iter, 32, 'sha512').toString('hex');
    assert.equal(ours, ref, `iter=${iter}`);
  }
  // Mật khẩu dài hơn một khối SHA-512
  const long = new Uint8Array(200).fill(7);
  assert.equal(Buffer.from(pbkdf2Sha512(long, salt, 3, 64)).toString('hex'), pbkdf2Sync(Buffer.from(long), Buffer.from(salt), 3, 64, 'sha512').toString('hex'));
});

test('khóa / mở file sao lưu: đúng mật khẩu mở được, sai mật khẩu hoặc bị sửa thì không', () => {
  const plain = JSON.stringify({ app: 'QuickPOS', kind: 'backup', tables: { customers: [{ phone: '0903456789' }] } });
  const text = lockBackup(plain, 'cotu2026', { created_at: '2026-12-18T01:00:00Z', business_name: 'Tạp hóa Cô Tư' });
  assert.ok(!text.includes('0903456789'), 'số điện thoại khách không còn đọc được');
  const h = readLockedHeader(text);
  assert.ok(h);
  assert.equal(h!.business_name, 'Tạp hóa Cô Tư');
  assert.equal(unlockBackup(h!, 'cotu2026'), plain);
  assert.equal(unlockBackup(h!, 'cotu2025'), null);
  const tampered = { ...h!, box: h!.box.slice(0, -4) + (h!.box.endsWith('AAAA') ? 'BBBB' : 'AAAA') };
  assert.equal(unlockBackup(tampered, 'cotu2026'), null);
  assert.equal(readLockedHeader(plain), null, 'file thường không phải file khóa');
});
