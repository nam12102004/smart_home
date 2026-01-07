package com.example.myapplication

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject

class DeviceApi(
  private val baseUrl: String = ServerConfig.BASE_URL,
  private val client: OkHttpClient = OkHttpClient(),
) {
  private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

  suspend fun listDevices(userId: String): DeviceListResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/devices"
      val req = Request.Builder()
        .url(url)
        .get()
        .addHeader("x-user-id", userId)
        .build()

      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()

        val ok = resp.isSuccessful && json?.optBoolean("ok", false) == true
        if (!ok) {
          return@withContext DeviceListResponse(false, emptyList(), json?.optString("error") ?: "REQUEST_FAILED")
        }

        val devicesJson = json.optJSONArray("devices") ?: JSONArray()
        val devices = mutableListOf<DeviceDto>()
        for (i in 0 until devicesJson.length()) {
          val d = devicesJson.optJSONObject(i) ?: continue
          devices.add(parseDevice(d))
        }

        return@withContext DeviceListResponse(true, devices, null)
      }
    } catch (_: Exception) {
      return@withContext DeviceListResponse(false, emptyList(), "NETWORK_ERROR")
    }
  }
  
  suspend fun setControl(userId: String, deviceId: String, controlKey: String, value: Boolean): DeviceResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/devices/" + deviceId + "/controls/" + controlKey
      val body = JSONObject().put("value", value).toString().toRequestBody(jsonMediaType)
      val req = Request.Builder().url(url).post(body).addHeader("x-user-id", userId).build()
      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()

        val ok = resp.isSuccessful && json?.optBoolean("ok", false) == true
        if (!ok) {
          return@withContext DeviceResponse(false, null, json?.optString("error") ?: "REQUEST_FAILED")
        }

        val deviceJson = json.optJSONObject("device")
        val device = if (deviceJson != null) parseDevice(deviceJson) else null
        return@withContext DeviceResponse(true, device, null)
      }
    } catch (_: Exception) {
      return@withContext DeviceResponse(false, null, "NETWORK_ERROR")
    }
  }

  suspend fun connectDevice(userId: String, code: String): DeviceResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/devices/connect"
      val payload = JSONObject().put("connectCode", code)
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
        if (!ok) {
          return@withContext DeviceResponse(false, null, json?.optString("error") ?: "REQUEST_FAILED")
        }

        val deviceJson = json.optJSONObject("device")
        val device = if (deviceJson != null) parseDevice(deviceJson) else null
        return@withContext DeviceResponse(true, device, null)
      }
    } catch (_: Exception) {
      return@withContext DeviceResponse(false, null, "NETWORK_ERROR")
    }
  }

  suspend fun unlinkDevice(userId: String, deviceId: String): Boolean = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/devices/" + deviceId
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

  suspend fun setLed(userId: String, deviceId: String, value: Boolean): DeviceResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/devices/" + deviceId + "/controls/led"
      val payload = JSONObject().put("value", value)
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
        if (!ok) {
          return@withContext DeviceResponse(false, null, json?.optString("error") ?: "REQUEST_FAILED")
        }

        val deviceJson = json.optJSONObject("device")
        val device = if (deviceJson != null) parseDevice(deviceJson) else null
        return@withContext DeviceResponse(true, device, null)
      }
    } catch (_: Exception) {
      return@withContext DeviceResponse(false, null, "NETWORK_ERROR")
    }
  }

  private fun parseDevice(d: JSONObject): DeviceDto {
    val sensorsJson = d.optJSONArray("sensors") ?: JSONArray()
    val sensors = mutableListOf<SensorDef>()
    for (i in 0 until sensorsJson.length()) {
      val s = sensorsJson.optJSONObject(i) ?: continue
      val label = if (s.has("label") && !s.isNull("label")) s.optString("label") else null
      val unit = if (s.has("unit") && !s.isNull("unit")) s.optString("unit") else null
      val dataType = if (s.has("dataType") && !s.isNull("dataType")) s.optString("dataType") else null
      sensors.add(
        SensorDef(
          key = s.optString("key", ""),
          label = label,
          unit = unit,
          dataType = dataType,
          isEnabled = s.optBoolean("isEnabled", true),
        )
      )
    }

    val controlsJson = d.optJSONArray("controls") ?: JSONArray()
    val controls = mutableListOf<ControlDef>()
    for (i in 0 until controlsJson.length()) {
      val c = controlsJson.optJSONObject(i) ?: continue
      val label = if (c.has("label") && !c.isNull("label")) c.optString("label") else null
      val dataType = if (c.has("dataType") && !c.isNull("dataType")) c.optString("dataType") else null
      controls.add(
        ControlDef(
          key = c.optString("key", ""),
          label = label,
          dataType = dataType,
          isEnabled = c.optBoolean("isEnabled", true),
        )
      )
    }

    val statusObj = d.optJSONObject("currentStatus")
    val status = mutableMapOf<String, String>()
    if (statusObj != null) {
      val it = statusObj.keys()
      while (it.hasNext()) {
        val k = it.next()
        val v = statusObj.opt(k)
        status[k] = when (v) {
          null -> ""
          is Number -> v.toString()
          is Boolean -> v.toString()
          else -> v.toString()
        }
      }
    }

    val lastSeenAt = if (d.has("lastSeenAt") && !d.isNull("lastSeenAt")) d.optString("lastSeenAt") else null

    val state = if (d.has("state") && !d.isNull("state")) d.optString("state") else null
    val roomId = if (d.has("roomId") && !d.isNull("roomId")) d.optString("roomId") else null
    val roomName = if (d.has("roomName") && !d.isNull("roomName")) d.optString("roomName") else null

    return DeviceDto(
      id = d.optString("id", ""),
      name = d.optString("name", ""),
      sensors = sensors.filter { it.key.isNotBlank() },
      controls = controls.filter { it.key.isNotBlank() },
      currentStatus = status,
      isOnline = d.optBoolean("isOnline", false),
      state = state,
      lastSeenAt = lastSeenAt,
      roomId = roomId,
      roomName = roomName,
    )
  }
}
