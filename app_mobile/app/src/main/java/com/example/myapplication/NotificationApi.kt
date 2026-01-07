package com.example.myapplication

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject

data class UserNotificationDto(
  val id: String,
  val title: String,
  val body: String,
  val createdAt: String?,
  val automationId: String?,
)

class NotificationApi(
  private val baseUrl: String = ServerConfig.BASE_URL,
  private val client: OkHttpClient = OkHttpClient(),
) {
  suspend fun listUnread(userId: String, limit: Int = 50): List<UserNotificationDto> = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/notifications/unread?limit=" + limit.coerceIn(1, 200)
      val req = Request.Builder().url(url).get().addHeader("x-user-id", userId).build()
      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull() ?: return@withContext emptyList()
        if (!resp.isSuccessful || json.optBoolean("ok", false) != true) return@withContext emptyList()
        val arr = json.optJSONArray("items") ?: JSONArray()
        val out = ArrayList<UserNotificationDto>(arr.length())
        for (i in 0 until arr.length()) {
          val n = arr.optJSONObject(i) ?: continue
          out.add(
            UserNotificationDto(
              id = n.optString("id", ""),
              title = n.optString("title", ""),
              body = n.optString("body", ""),
              createdAt = if (n.has("createdAt") && !n.isNull("createdAt")) n.optString("createdAt") else null,
              automationId = if (n.has("automationId") && !n.isNull("automationId")) n.optString("automationId") else null,
            )
          )
        }
        return@withContext out
      }
    } catch (_: Exception) {
      return@withContext emptyList()
    }
  }

  suspend fun markRead(userId: String, id: String): Boolean = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/notifications/" + id + "/read"
      val emptyBody = ByteArray(0).toRequestBody(null)
      val req = Request.Builder().url(url).post(emptyBody).addHeader("x-user-id", userId).build()
      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()
        return@withContext resp.isSuccessful && json?.optBoolean("ok", false) == true
      }
    } catch (_: Exception) {
      return@withContext false
    }
  }
}
