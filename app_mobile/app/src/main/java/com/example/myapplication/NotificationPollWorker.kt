package com.example.myapplication

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters

private const val CHANNEL_ID = "automation_notifications"
private const val CHANNEL_NAME = "Automation"

class NotificationPollWorker(
  appContext: Context,
  params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

  override suspend fun doWork(): Result {
    val userId = AuthStore(applicationContext).getUserId()?.trim().orEmpty()
    if (userId.isBlank()) return Result.success()

    if (Build.VERSION.SDK_INT >= 33) {
      val granted = ContextCompat.checkSelfPermission(applicationContext, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
      if (!granted) return Result.success()
    }

    ensureChannel(applicationContext)

    val api = NotificationApi()
    val unread = api.listUnread(userId, limit = 50)
    if (unread.isEmpty()) return Result.success()

    val nm = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    for (n in unread) {
      if (n.id.isBlank()) continue
      val title = n.title.ifBlank { "Thông báo" }
      val body = n.body.ifBlank { "" }

      val notification = NotificationCompat.Builder(applicationContext, CHANNEL_ID)
        .setSmallIcon(android.R.drawable.ic_dialog_info)
        .setContentTitle(title)
        .setContentText(body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        .setPriority(NotificationCompat.PRIORITY_DEFAULT)
        .setAutoCancel(true)
        .build()

      nm.notify(n.id.hashCode(), notification)
      api.markRead(userId, n.id)
    }

    return Result.success()
  }

  private fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val existing = nm.getNotificationChannel(CHANNEL_ID)
    if (existing != null) return

    val channel = NotificationChannel(CHANNEL_ID, CHANNEL_NAME, NotificationManager.IMPORTANCE_DEFAULT)
    nm.createNotificationChannel(channel)
  }
}
