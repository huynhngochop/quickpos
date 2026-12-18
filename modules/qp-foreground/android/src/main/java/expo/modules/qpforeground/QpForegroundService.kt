package expo.modules.qpforeground

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager

/**
 * Dịch vụ foreground loại connectedDevice có thông báo cố định. Khóa CPU + Wi‑Fi CHỈ giữ khi có máy nhân viên đang nối
 * (locks = true) để đỡ hao pin; vuốt tắt app thì dịch vụ dừng (stopWithTask).
 */
class QpForegroundService : Service() {
  private var cpuLock: PowerManager.WakeLock? = null
  private var wifiLock: WifiManager.WifiLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val title = intent?.getStringExtra(EXTRA_TITLE) ?: "QuickPOS"
    val body = intent?.getStringExtra(EXTRA_BODY) ?: ""
    val locks = intent?.getBooleanExtra(EXTRA_LOCKS, false) ?: false
    val notification = buildNotification(title, body)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
    setLocks(locks)
    return START_NOT_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    stopSelf()
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    setLocks(false)
    super.onDestroy()
  }

  private fun setLocks(on: Boolean) {
    if (on) {
      if (cpuLock?.isHeld != true) {
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        cpuLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "QuickPOS:host").apply {
          setReferenceCounted(false)
          acquire()
        }
      }
      if (wifiLock?.isHeld != true) {
        val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        @Suppress("DEPRECATION")
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) WifiManager.WIFI_MODE_FULL_LOW_LATENCY else WifiManager.WIFI_MODE_FULL_HIGH_PERF
        wifiLock = wm.createWifiLock(mode, "QuickPOS:host").apply {
          setReferenceCounted(false)
          acquire()
        }
      }
    } else {
      cpuLock?.let { if (it.isHeld) it.release() }
      wifiLock?.let { if (it.isHeld) it.release() }
      cpuLock = null
      wifiLock = null
    }
  }

  private fun buildNotification(title: String, body: String): Notification {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CHANNEL_ID) == null) {
      nm.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Máy chủ quán", NotificationManager.IMPORTANCE_LOW).apply {
          setShowBadge(false)
        },
      )
    }
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    val tap = launch?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
    var icon = resources.getIdentifier("notification_icon", "drawable", packageName)
    if (icon == 0) icon = applicationInfo.icon
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, CHANNEL_ID) else @Suppress("DEPRECATION") Notification.Builder(this)
    builder
      .setContentTitle(title)
      .setContentText(body)
      .setSmallIcon(icon)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
    if (tap != null) builder.setContentIntent(tap)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
    return builder.build()
  }

  companion object {
    const val EXTRA_TITLE = "title"
    const val EXTRA_BODY = "body"
    const val EXTRA_LOCKS = "locks"
    private const val CHANNEL_ID = "qp-host"
    private const val NOTIFICATION_ID = 4711
  }
}
