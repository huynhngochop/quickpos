// Ghi biến môi trường của bản lên cửa hàng vào eas.json (profile production) trước khi chạy `eas build`.
// Máy build của EAS KHÔNG nhận biến môi trường của job GitHub: biến nào app cần lúc đóng gói phải nằm trong eas.json
// (hoặc trên expo.dev). Thiếu thì bản trên cửa hàng mất quảng cáo, mất link chính sách…
//   node scripts/set-eas-env.mjs            (đọc từ biến môi trường của job)
// Bản lưu trên máy: không bao giờ đặt EXPO_PUBLIC_SUPABASE_* và luôn EXPO_PUBLIC_DEMO_SAMPLE=0.
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../eas.json', import.meta.url);
const eas = JSON.parse(readFileSync(file, 'utf8'));
const env = (eas.build.production.env ??= {});

const PASS = [
  'EXPO_PUBLIC_ADMOB_BANNER_ANDROID',
  'EXPO_PUBLIC_ADMOB_BANNER_IOS',
  'EXPO_PUBLIC_POLICY_URL',
  'EXPO_PUBLIC_SUPPORT_PHONE',
  'EXPO_PUBLIC_EAS_PROJECT_ID',
];
for (const k of PASS) if (process.env[k]) env[k] = process.env[k];
env.EXPO_PUBLIC_DEMO_SAMPLE = '0';
env.EXPO_PUBLIC_BILLING = 'store';
delete env.EXPO_PUBLIC_SUPABASE_URL;
delete env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

const missing = [];
if (!env.EXPO_PUBLIC_POLICY_URL || env.EXPO_PUBLIC_POLICY_URL.includes('example.com')) missing.push('EXPO_PUBLIC_POLICY_URL');
if (!env.EXPO_PUBLIC_ADMOB_BANNER_ANDROID) missing.push('EXPO_PUBLIC_ADMOB_BANNER_ANDROID');
if (!env.EXPO_PUBLIC_ADMOB_BANNER_IOS) missing.push('EXPO_PUBLIC_ADMOB_BANNER_IOS');

writeFileSync(file, `${JSON.stringify(eas, null, 2)}\n`);
console.log('eas.json production.env:', Object.keys(env).sort().join(', '));
if (missing.includes('EXPO_PUBLIC_POLICY_URL')) {
  // Cả App Store và Google Play bắt buộc có link chính sách quyền riêng tư trong app
  console.error('Thiếu link chính sách quyền riêng tư (secret EXPO_PUBLIC_POLICY_URL) — không build bản lên cửa hàng.');
  process.exit(1);
}
for (const k of missing) console.warn(`Cảnh báo: thiếu ${k} — bản này sẽ không hiện quảng cáo trên nền tảng đó.`);
