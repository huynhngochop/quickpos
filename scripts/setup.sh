#!/usr/bin/env bash
# Cài thư viện cho QuickPOS.
#   npm run setup            → cài ĐÚNG phiên bản đã khóa trong package-lock.json (npm ci). CI và mọi bản build dùng cách này,
#                              để bản lên cửa hàng giống hệt bản đã QA.
#   bash scripts/setup.sh --update
#                            → nâng thư viện lên bản mới khớp SDK 57 (expo install), ghi lại package-lock.json.
#                              Chỉ chạy có chủ đích, rồi chạy test + QA và commit lockfile mới.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "${1:-}" != "--update" ]]; then
  if [[ ! -f package-lock.json ]]; then
    echo "Thiếu package-lock.json — chạy: bash scripts/setup.sh --update" >&2
    exit 1
  fi
  npm ci --no-audit --no-fund
  echo
  echo "Xong. Tạo file .env từ .env.example rồi chạy: npx expo run:android"
  exit 0
fi

npm install expo@~57.0.0

npx expo install \
  react react-native react-dom react-native-web \
  expo-router expo-linking expo-constants expo-status-bar expo-font expo-splash-screen \
  react-native-safe-area-context react-native-screens \
  @react-native-async-storage/async-storage @react-native-community/netinfo \
  expo-sqlite expo-secure-store expo-crypto expo-speech expo-haptics \
  expo-notifications expo-device expo-application expo-intent-launcher expo-screen-orientation \
  react-native-svg @expo-google-fonts/be-vietnam-pro \
  expo-print expo-sharing expo-camera expo-file-system expo-document-picker expo-keep-awake expo-iap

npm install \
  @supabase/supabase-js@^2 \
  @tanstack/react-query@^5 \
  zustand@^5 \
  react-hook-form@^7 @hookform/resolvers@^5 zod@^4 \
  react-native-qrcode-svg@^6 \
  react-native-tcp-socket@^6 tweetnacl@^1 \
  react-native-google-mobile-ads@^16

npm install -D typescript @types/react tsx

npx expo install --fix
npx expo-doctor@latest || true

echo
echo "Đã nâng thư viện. Chạy npx tsc --noEmit, npm test, QA rồi commit package.json + package-lock.json."
