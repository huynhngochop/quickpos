// Chặn bản phát hành lỡ bật dữ liệu mẫu (giả lập "khách đã chuyển khoản") hoặc lỡ nối máy chủ chưa có.
//   node scripts/check-release-env.mjs
const bad = [];
if (process.env.EXPO_PUBLIC_DEMO_SAMPLE === '1') bad.push('EXPO_PUBLIC_DEMO_SAMPLE=1 (dữ liệu mẫu, tự báo tiền về)');
if (process.env.EXPO_PUBLIC_SUPABASE_URL) bad.push('EXPO_PUBLIC_SUPABASE_URL đang có giá trị (bản phát hành chưa nối máy chủ)');
if (bad.length) {
  console.error(`Bản phát hành cấu hình sai:\n - ${bad.join('\n - ')}`);
  process.exit(1);
}
console.log('Cấu hình bản phát hành: lưu trên máy, không dữ liệu mẫu.');
