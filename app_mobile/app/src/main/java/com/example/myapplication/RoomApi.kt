package com.example.myapplication

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject

class RoomApi(
  private val baseUrl: String = ServerConfig.BASE_URL,
  private val client: OkHttpClient = OkHttpClient(),
) {
  private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

  suspend fun listRooms(userId: String): RoomListResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/rooms"
      val req = Request.Builder()
        .url(url)
        .get()
        .addHeader("x-user-id", userId)
        .build()

      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()
        val ok = resp.isSuccessful && json?.optBoolean("ok", false) == true
        if (!ok) return@withContext RoomListResponse(false, emptyList(), json?.optString("error") ?: "REQUEST_FAILED")

        val roomsJson = json.optJSONArray("rooms") ?: JSONArray()
        val rooms = mutableListOf<RoomDto>()
        for (i in 0 until roomsJson.length()) {
          val r = roomsJson.optJSONObject(i) ?: continue
          rooms.add(RoomDto(id = r.optString("id", ""), name = r.optString("name", "")))
        }
        return@withContext RoomListResponse(true, rooms, null)
      }
    } catch (_: Exception) {
      return@withContext RoomListResponse(false, emptyList(), "NETWORK_ERROR")
    }
  }

  suspend fun createRoom(userId: String, name: String): RoomResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/rooms"
      val payload = JSONObject().put("name", name)
      val body = payload.toString().toRequestBody(jsonMediaType)

      val req = Request.Builder()
        .url(url)
        .post(body)
        .addHeader("x-user-id", userId)
        .build()

      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()
        val ok = resp.isSuccessful && json?.optBoolean("ok", false) == true
        if (!ok) return@withContext RoomResponse(false, null, json?.optString("error") ?: "REQUEST_FAILED")

        val r = json.optJSONObject("room")
        val room = if (r != null) RoomDto(id = r.optString("id", ""), name = r.optString("name", "")) else null
        return@withContext RoomResponse(true, room, null)
      }
    } catch (_: Exception) {
      return@withContext RoomResponse(false, null, "NETWORK_ERROR")
    }
  }

  suspend fun addDeviceToRoom(userId: String, roomId: String, deviceId: String): Boolean = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/rooms/" + roomId + "/devices"
      val payload = JSONObject().put("deviceId", deviceId)
      val body = payload.toString().toRequestBody(jsonMediaType)

      val req = Request.Builder()
        .url(url)
        .post(body)
        .addHeader("x-user-id", userId)
        .build()

      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()
        return@withContext resp.isSuccessful && json?.optBoolean("ok", false) == true
      }
    } catch (_: Exception) {
      return@withContext false
    }
  }

  suspend fun removeDeviceFromRoom(userId: String, roomId: String, deviceId: String): Boolean = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/rooms/" + roomId + "/devices/" + deviceId
      val req = Request.Builder()
        .url(url)
        .delete()
        .addHeader("x-user-id", userId)
        .build()

      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()
        return@withContext resp.isSuccessful && json?.optBoolean("ok", false) == true
      }
    } catch (_: Exception) {
      return@withContext false
    }
  }

  suspend fun deleteRoom(userId: String, roomId: String): Boolean = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/rooms/" + roomId
      val req = Request.Builder()
        .url(url)
        .delete()
        .addHeader("x-user-id", userId)
        .build()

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
