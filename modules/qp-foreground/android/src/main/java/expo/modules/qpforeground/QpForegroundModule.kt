package expo.modules.qpforeground

import android.content.Intent
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Bật / tắt dịch vụ chạy nền của máy chủ quán (src/features/lan/foreground.ts). */
class QpForegroundModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("QpForeground")

    Function("start") { title: String, body: String, locks: Boolean ->
      val ctx = appContext.reactContext ?: return@Function false
      val intent = Intent(ctx, QpForegroundService::class.java)
        .putExtra(QpForegroundService.EXTRA_TITLE, title)
        .putExtra(QpForegroundService.EXTRA_BODY, body)
        .putExtra(QpForegroundService.EXTRA_LOCKS, locks)
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ctx.startForegroundService(intent) else ctx.startService(intent)
        true
      } catch (e: Exception) {
        // Android 12+: không được bật dịch vụ khi app đang ở nền — JS sẽ thử lại khi app mở lại
        false
      }
    }

    Function("stop") {
      val ctx = appContext.reactContext ?: return@Function false
      ctx.stopService(Intent(ctx, QpForegroundService::class.java))
    }
  }
}
