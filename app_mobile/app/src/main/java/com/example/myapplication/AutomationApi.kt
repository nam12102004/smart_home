package com.example.myapplication

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject

class AutomationApi(
  private val baseUrl: String = ServerConfig.BASE_URL,
  private val client: OkHttpClient = OkHttpClient(),
) {
  private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

  suspend fun listAutomations(userId: String): AutomationListResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/automations"
      val req = Request.Builder().url(url).get().addHeader("x-user-id", userId).build()
      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()
        val ok = resp.isSuccessful && json?.optBoolean("ok", false) == true
        if (!ok) return@withContext AutomationListResponse(false, emptyList(), json?.optString("error") ?: "REQUEST_FAILED")

        val itemsJson = json.optJSONArray("items") ?: JSONArray()
        val items = mutableListOf<AutomationPlanDto>()
        for (i in 0 until itemsJson.length()) {
          val a = itemsJson.optJSONObject(i) ?: continue
          items.add(parseAutomation(a))
        }
        return@withContext AutomationListResponse(true, items, null)
      }
    } catch (_: Exception) {
      return@withContext AutomationListResponse(false, emptyList(), "NETWORK_ERROR")
    }
  }

  suspend fun createAutomation(userId: String, bodyJson: JSONObject): AutomationItemResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/automations"
      val body = bodyJson.toString().toRequestBody(jsonMediaType)
      val req = Request.Builder().url(url).post(body).addHeader("x-user-id", userId).build()
      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()
        val ok = resp.isSuccessful && json?.optBoolean("ok", false) == true
        if (!ok) return@withContext AutomationItemResponse(false, null, json?.optString("message") ?: "REQUEST_FAILED")
        val itemJson = json.optJSONObject("item")
        val item = if (itemJson != null) parseAutomation(itemJson) else null
        return@withContext AutomationItemResponse(true, item, null)
      }
    } catch (_: Exception) {
      return@withContext AutomationItemResponse(false, null, "NETWORK_ERROR")
    }
  }

  suspend fun updateAutomation(userId: String, id: String, patchJson: JSONObject): AutomationItemResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/automations/" + id
      val body = patchJson.toString().toRequestBody(jsonMediaType)
      val req = Request.Builder().url(url).put(body).addHeader("x-user-id", userId).build()
      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()
        val ok = resp.isSuccessful && json?.optBoolean("ok", false) == true
        if (!ok) return@withContext AutomationItemResponse(false, null, json?.optString("message") ?: "REQUEST_FAILED")
        val itemJson = json.optJSONObject("item")
        val item = if (itemJson != null) parseAutomation(itemJson) else null
        return@withContext AutomationItemResponse(true, item, null)
      }
    } catch (_: Exception) {
      return@withContext AutomationItemResponse(false, null, "NETWORK_ERROR")
    }
  }

  suspend fun deleteAutomation(userId: String, id: String): Boolean = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/automations/" + id
      val req = Request.Builder().url(url).delete().addHeader("x-user-id", userId).build()
      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()
        return@withContext resp.isSuccessful && json?.optBoolean("ok", false) == true
      }
    } catch (_: Exception) {
      return@withContext false
    }
  }

  suspend fun listSchedules(userId: String): ScheduleListResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/schedules"
      val req = Request.Builder().url(url).get().addHeader("x-user-id", userId).build()
      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()
        val ok = resp.isSuccessful && json?.optBoolean("ok", false) == true
        if (!ok) return@withContext ScheduleListResponse(false, emptyList(), json?.optString("error") ?: "REQUEST_FAILED")

        val itemsJson = json.optJSONArray("items") ?: JSONArray()
        val items = mutableListOf<ScheduleDto>()
        for (i in 0 until itemsJson.length()) {
          val s = itemsJson.optJSONObject(i) ?: continue
          items.add(parseSchedule(s))
        }
        return@withContext ScheduleListResponse(true, items, null)
      }
    } catch (_: Exception) {
      return@withContext ScheduleListResponse(false, emptyList(), "NETWORK_ERROR")
    }
  }

  suspend fun createSchedule(userId: String, bodyJson: JSONObject): ScheduleItemResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/schedules"
      val body = bodyJson.toString().toRequestBody(jsonMediaType)
      val req = Request.Builder().url(url).post(body).addHeader("x-user-id", userId).build()
      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()
        val ok = resp.isSuccessful && json?.optBoolean("ok", false) == true
        if (!ok) return@withContext ScheduleItemResponse(false, null, json?.optString("message") ?: "REQUEST_FAILED")
        val itemJson = json.optJSONObject("item")
        val item = if (itemJson != null) parseSchedule(itemJson) else null
        return@withContext ScheduleItemResponse(true, item, null)
      }
    } catch (_: Exception) {
      return@withContext ScheduleItemResponse(false, null, "NETWORK_ERROR")
    }
  }

  suspend fun updateSchedule(userId: String, id: String, patchJson: JSONObject): ScheduleItemResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/schedules/" + id
      val body = patchJson.toString().toRequestBody(jsonMediaType)
      val req = Request.Builder().url(url).put(body).addHeader("x-user-id", userId).build()
      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()
        val ok = resp.isSuccessful && json?.optBoolean("ok", false) == true
        if (!ok) return@withContext ScheduleItemResponse(false, null, json?.optString("message") ?: "REQUEST_FAILED")
        val itemJson = json.optJSONObject("item")
        val item = if (itemJson != null) parseSchedule(itemJson) else null
        return@withContext ScheduleItemResponse(true, item, null)
      }
    } catch (_: Exception) {
      return@withContext ScheduleItemResponse(false, null, "NETWORK_ERROR")
    }
  }

  suspend fun deleteSchedule(userId: String, id: String): Boolean = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/schedules/" + id
      val req = Request.Builder().url(url).delete().addHeader("x-user-id", userId).build()
      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()
        return@withContext resp.isSuccessful && json?.optBoolean("ok", false) == true
      }
    } catch (_: Exception) {
      return@withContext false
    }
  }

  private fun parseAutomation(a: JSONObject): AutomationPlanDto {
    val id = a.optString("id", "")
    val name = a.optString("name", "")
    val enabled = a.optBoolean("enabled", true)
    val priority = a.optInt("priority", 1)
    val repeatMode = a.optString("repeatMode", "while_true")

    val conditionsJson = a.optJSONArray("conditions") ?: JSONArray()
    val conditions = mutableListOf<AutomationConditionDto>()
    for (i in 0 until conditionsJson.length()) {
      val c = conditionsJson.optJSONObject(i) ?: continue
      val rawValue = if (c.has("value") && !c.isNull("value")) c.opt("value") else null
      conditions.add(
        AutomationConditionDto(
          deviceId = c.optString("deviceId", ""),
          sensorKey = c.optString("sensorKey", ""),
          op = c.optString("op", ">"),
          value = rawValue,
        )
      )
    }

    val stepsJson = a.optJSONArray("steps") ?: JSONArray()
    val steps = mutableListOf<AutomationStepDto>()
    for (i in 0 until stepsJson.length()) {
      val s = stepsJson.optJSONObject(i) ?: continue
      val kind = s.optString("kind", "control")
      if (kind == "notify") {
        steps.add(
          AutomationStepDto(
            kind = "notify",
            delayMs = s.optLong("delayMs", 0L),
            title = s.optString("title", ""),
            body = s.optString("body", ""),
          )
        )
        continue
      }
      steps.add(
        AutomationStepDto(
          kind = "control",
          deviceId = s.optString("deviceId", ""),
          controlKey = s.optString("controlKey", ""),
          value = s.optBoolean("value", true),
          delayMs = s.optLong("delayMs", 0L),
          durationMs = s.optLong("durationMs", 0L),
        )
      )
    }

    return AutomationPlanDto(id, name, enabled, priority, repeatMode, conditions, steps)
  }

  private fun parseSchedule(s: JSONObject): ScheduleDto {
    val id = s.optString("id", "")
    val name = s.optString("name", "")
    val enabled = s.optBoolean("enabled", true)
    val priority = s.optInt("priority", 1)
    val type = s.optString("type", "oneShot")
    val timeOfDay = if (s.has("timeOfDay") && !s.isNull("timeOfDay")) s.optString("timeOfDay") else null
    val runAt = if (s.has("runAt") && !s.isNull("runAt")) s.optString("runAt") else null
    val nextRunAt = if (s.has("nextRunAt") && !s.isNull("nextRunAt")) s.optString("nextRunAt") else null

    val daysJson = s.optJSONArray("daysOfWeek") ?: JSONArray()
    val days = mutableListOf<Int>()
    for (i in 0 until daysJson.length()) {
      days.add(daysJson.optInt(i))
    }

    val stepsJson = s.optJSONArray("steps") ?: JSONArray()
    val steps = mutableListOf<ScheduleStepDto>()
    for (i in 0 until stepsJson.length()) {
      val st = stepsJson.optJSONObject(i) ?: continue
      steps.add(
        ScheduleStepDto(
          deviceId = st.optString("deviceId", ""),
          controlKey = st.optString("controlKey", ""),
          value = st.optBoolean("value", true),
          delayMs = st.optLong("delayMs", 0L),
          durationMs = st.optLong("durationMs", 0L),
        )
      )
    }

    return ScheduleDto(id, name, enabled, priority, type, timeOfDay, days, runAt, nextRunAt, steps)
  }
}
