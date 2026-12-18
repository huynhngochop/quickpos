// Cấu hình Gradle cho bản Android (giữ được khi chạy `expo prebuild`).
//
// Kotlin 2.2: thư viện quảng cáo Google (play-services-ads 25.x) được biên dịch bằng Kotlin 2.3,
// trình biên dịch Kotlin 2.1 mặc định không đọc được; Kotlin 2.2 đọc được (tương thích tới bản kế tiếp).
// Không lên 2.3: nhiều module của React Native / Expo chưa chạy với 2.3.
// Hai bước, vì `android.kotlinVersion` chỉ đổi KSP và các module Expo, không đổi Kotlin Gradle Plugin:
//   1. đặt android.kotlinVersion trong gradle.properties;
//   2. ghi rõ phiên bản cho dòng classpath của Kotlin Gradle Plugin trong android/build.gradle.
const fs = require('fs');
const path = require('path');
const {
  withAppBuildGradle, withDangerousMod, withGradleProperties, withProjectBuildGradle,
} = require('expo/config-plugins');

const KOTLIN_VERSION = '2.2.20';

function withKotlinProperty(config) {
  return withGradleProperties(config, (cfg) => {
    const existing = cfg.modResults.find((item) => item.type === 'property' && item.key === 'android.kotlinVersion');
    if (existing) existing.value = KOTLIN_VERSION;
    else cfg.modResults.push({ type: 'property', key: 'android.kotlinVersion', value: KOTLIN_VERSION });
    return cfg;
  });
}

function withKotlinGradlePlugin(config) {
  return withProjectBuildGradle(config, (cfg) => {
    cfg.modResults.contents = cfg.modResults.contents.replace(
      /classpath\(?\s*['"]org\.jetbrains\.kotlin:kotlin-gradle-plugin(:[^'"]*)?['"]\s*\)?/,
      `classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:${KOTLIN_VERSION}")`,
    );
    return cfg;
  });
}

// ---- Dung lượng: bật R8 (thu gọn + làm rối mã Java/Kotlin) và bỏ tài nguyên không dùng ở bản release ----
// Template Expo đọc hai thuộc tính này trong android/app/build.gradle (mặc định tắt).
const SIZE_PROPS = {
  'android.enableMinifyInReleaseBuilds': 'true',
  'android.enableShrinkResourcesInReleaseBuilds': 'true',
  // R8 cần nhiều bộ nhớ hơn mặc định 2 GB của template (thiếu thì "OutOfMemoryError: Java heap space")
  'org.gradle.jvmargs': '-Xmx4096m -XX:MaxMetaspaceSize=1024m -Dfile.encoding=UTF-8',
};

function withReleaseSizeProps(config) {
  return withGradleProperties(config, (cfg) => {
    for (const [key, value] of Object.entries(SIZE_PROPS)) {
      const existing = cfg.modResults.find((item) => item.type === 'property' && item.key === key);
      if (existing) existing.value = value;
      else cfg.modResults.push({ type: 'property', key, value });
    }
    return cfg;
  });
}

// Giữ lớp gọi qua JNI / phản chiếu mà thư viện chưa tự khai báo luật giữ (R8 xóa nhầm là văng lúc chạy)
const KEEP_RULES = `
# --- QuickPOS (plugins/with-android-build-tweaks.js) ---
-keep class com.asterinet.react.tcpsocket.** { *; }
-keep class expo.modules.qpforeground.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }
-keep class com.facebook.hermes.unicode.** { *; }
-keep class com.facebook.jni.** { *; }
-dontwarn com.google.android.gms.**
`;

function withKeepRules(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      if (!current.includes('# --- QuickPOS')) fs.writeFileSync(file, current + KEEP_RULES);
      return cfg;
    },
  ]);
}

// ---- Ký bản release bằng khóa riêng khi có thuộc tính QP_RELEASE_STORE_FILE (CI đặt từ secret) ----
// Không có thì giữ khóa debug của template (chỉ để thử trên máy mình, CI không đăng bản này công khai).
function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let s = cfg.modResults.contents;
    if (s.includes('QP_RELEASE_STORE_FILE')) return cfg;
    // Template có lúc viết `signingConfig signingConfigs.debug`, có lúc `signingConfig = signingConfigs.debug`
    const buildTypeRe = /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig(\s*=\s*|\s+)signingConfigs\.debug/;
    if (!buildTypeRe.test(s)) throw new Error('with-android-build-tweaks: không tìm thấy signingConfig của bản release');
    s = s.replace(
      buildTypeRe,
      "$1signingConfig$2(findProperty('QP_RELEASE_STORE_FILE') ? signingConfigs.release : signingConfigs.debug)",
    );
    s = s.replace(
      /signingConfigs\s*\{/,
      `signingConfigs {
        release {
            if (findProperty('QP_RELEASE_STORE_FILE')) {
                storeFile file(findProperty('QP_RELEASE_STORE_FILE'))
                storePassword findProperty('QP_RELEASE_STORE_PASSWORD')
                keyAlias findProperty('QP_RELEASE_KEY_ALIAS')
                keyPassword findProperty('QP_RELEASE_KEY_PASSWORD')
            }
        }`,
    );
    cfg.modResults.contents = s;
    return cfg;
  });
}

module.exports = function withAndroidBuildTweaks(config) {
  return withReleaseSigning(withKeepRules(withReleaseSizeProps(withKotlinGradlePlugin(withKotlinProperty(config)))));
};
