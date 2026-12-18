# Xuất app QuickPOS cho Android và iOS

Có 3 cách. Cách 1 dễ nhất: build trên máy chủ của Expo (EAS), không cần Android Studio hay máy Mac.

| Muốn có | File | Cần tài khoản | Cách |
| --- | --- | --- | --- |
| Cài thử trên điện thoại Android | `.apk` | Expo (miễn phí) | 1 hoặc 3 |
| Cài thử trên iPhone | bản "internal" | Expo + **Apple Developer (99 USD/năm)** | 1 |
| Chạy trên iOS Simulator (máy Mac) | `.app` | Expo, hoặc không cần nếu dùng cách 3 | 1 hoặc 3 |
| Lên Google Play | `.aab` | Expo + Google Play Console (25 USD một lần) | 1 |
| Lên App Store / TestFlight | `.ipa` | Expo + Apple Developer | 1 |

iPhone không cài được file tải từ ngoài như Android: muốn chạy trên iPhone thật thì bắt buộc có Apple Developer.

## Chuẩn bị (một lần)

```bash
npm run setup                     # cài thư viện
npm install -g eas-cli
eas login                         # tài khoản expo.dev
eas init                          # tạo project trên Expo, ghi projectId vào app.json
```

Đặt biến môi trường cho bản build (app chỉ cần URL và anon key — không đặt khóa bí mật nào ở đây):

```bash
for ENVNAME in preview production; do
  eas env:create --environment $ENVNAME --name EXPO_PUBLIC_SUPABASE_URL      --value https://<project>.supabase.co --visibility plaintext
  eas env:create --environment $ENVNAME --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon key>                   --visibility plaintext
  eas env:create --environment $ENVNAME --name EXPO_PUBLIC_SUPPORT_PHONE     --value <hotline>                    --visibility plaintext
  eas env:create --environment $ENVNAME --name EXPO_PUBLIC_POLICY_URL        --value <link chính sách>            --visibility plaintext
  eas env:create --environment $ENVNAME --name EXPO_PUBLIC_EAS_PROJECT_ID    --value <projectId vừa tạo>          --visibility plaintext
done
```

## Cách 1 — Build trên Expo (khuyên dùng)

```bash
# Android: file .apk cài thẳng, gửi link cho chủ quán thử
eas build --platform android --profile preview

# iOS Simulator (không cần Apple Developer)
eas build --platform ios --profile simulator

# iPhone thật: đăng ký máy thử trước, rồi build (EAS tự tạo chứng chỉ, hỏi đăng nhập Apple)
eas device:create
eas build --platform ios --profile preview

# Bản lên store
eas build --platform all --profile production
eas submit --platform android     # lên Google Play, track "internal"
eas submit --platform ios         # lên TestFlight
```

Xong mỗi lệnh, EAS in đường link tải file và mã QR — quét bằng điện thoại để cài.

## Cách 2 — Build trên máy của bạn

```bash
npx expo run:android --variant release     # cần Android Studio + JDK 17
npx expo run:ios --configuration Release   # cần máy Mac + Xcode
```

## Cách 3 — GitHub Actions (đẩy code lên GitHub là có file)

File `.github/workflows/build-apps.yml`. Đặt secrets `EXPO_PUBLIC_*` trong Settings → Secrets → Actions, rồi vào
tab **Actions → Build apps → Run workflow**. Kết quả tải ở mục Artifacts:

- `QuickPOS-android-apk` — `.apk`. Có khóa ký riêng (4 secret bên dưới) thì APK còn được đăng lên mục Releases;
  chưa có thì APK ký bằng khóa debug công khai của template Expo, chỉ tải ở Artifacts (ai cũng ký được APK giả cùng khóa
  đó và cài đè lên app thật, nên không đăng công khai)
- `QuickPOS-ios-simulator` — `.app` cho Simulator
- Chọn "store" + secret `EXPO_TOKEN` → build `.aab` + `.ipa` trên Expo như cách 1

### Khóa ký APK riêng (một lần)

```bash
keytool -genkeypair -v -storetype PKCS12 -keystore quickpos-release.keystore -alias quickpos -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 quickpos-release.keystore > keystore.b64   # macOS: base64 -i quickpos-release.keystore -o keystore.b64
```

Secrets: `ANDROID_KEYSTORE_BASE64` (nội dung keystore.b64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`quickpos`),
`ANDROID_KEY_PASSWORD`. Cất file keystore + mật khẩu ở nơi an toàn: mất là không cập nhật được APK đã cài.
Đổi từ khóa debug sang khóa riêng: máy đã cài APK cũ phải **sao lưu dữ liệu → gỡ app → cài APK mới → khôi phục**
(Android không cho cài đè app khác chữ ký).

### Bản lên cửa hàng (EAS)

Máy build của EAS **không nhận** biến môi trường của job GitHub. Job `eas-store` chạy `scripts/set-eas-env.mjs` để ghi
`EXPO_PUBLIC_POLICY_URL`, `EXPO_PUBLIC_ADMOB_BANNER_*`, `EXPO_PUBLIC_SUPPORT_PHONE`, `EXPO_PUBLIC_EAS_PROJECT_ID` vào
`eas.json` (profile production) trước khi build; thiếu link chính sách thì dừng. `scripts/check-release-env.mjs` chặn bản
phát hành lỡ bật dữ liệu mẫu (`EXPO_PUBLIC_DEMO_SAMPLE=1`) hoặc lỡ có `EXPO_PUBLIC_SUPABASE_URL`.
Đặt biến trên expo.dev cho environment `production` cũng được, nhưng đừng đặt `EXPO_PUBLIC_SUPABASE_*` khi chưa có máy chủ.

### Thư viện

`npm run setup` = `npm ci` theo `package-lock.json` (bản lên cửa hàng giống hệt bản đã QA). Nâng thư viện có chủ đích:
`bash scripts/setup.sh --update`, chạy `npx tsc --noEmit`, `npm test`, QA rồi commit lockfile mới.

## Trước khi phát hành thật

- [ ] Biểu tượng: `assets/images/*` sinh từ `scripts/make-icons.mjs` — thay nếu có logo chính thức.
- [ ] `vn.quickpos.app` (Android package / iOS bundle id) là tên tạm: đổi trước lần lên store đầu tiên, sau đó không đổi được.
- [ ] Trang chính sách dữ liệu (`EXPO_PUBLIC_POLICY_URL`) và mục "Xóa tài khoản" — Google Play và App Store đều kiểm tra.
- [ ] Google Play: khai báo dữ liệu thu thập (Data safety) — có SDK quảng cáo Google (thông tin máy, địa chỉ mạng); quyền `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` cần giải thích lý do (báo tiền khi tắt màn hình); khai báo dịch vụ chạy nền loại `connectedDevice` (máy chủ quán, gói Pro) kèm video ngắn.
- [ ] App Store: App Privacy khai SDK quảng cáo (dữ liệu không liên kết người dùng, không theo dõi).
- [ ] Thông báo đẩy: iOS cần APNs key (EAS hỏi khi build). Android cần dự án Firebase: tải `google-services.json`, khai báo `"googleServicesFile": "./google-services.json"` trong `app.json` → `android`, và tải khóa FCM V1 lên bằng `eas credentials`. Thiếu bước này app vẫn chạy, chỉ không báo được khi tắt màn hình.
- [ ] Thử trên máy Android tầm thấp, chữ hệ thống lớn nhất, mạng chậm (CLAUDE.md).
