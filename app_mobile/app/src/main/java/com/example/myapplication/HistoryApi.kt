package com.example.myapplication

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject

class HistoryApi(
  private val baseUrl: String = ServerConfig.BASE_URL,
  private val client: OkHttpClient = OkHttpClient(),
) {
  suspend fun getDeviceSeries(userId: String, deviceId: String, minutes: Int = 10, intervalSec: Int = 1): DeviceSeriesResponse =
    withContext(Dispatchers.IO) {
      try {
        val url = baseUrl.trimEnd('/') + "/api/history/devices/" + deviceId + "/sensors?minutes=" + minutes + "&intervalSec=" + intervalSec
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
            return@withContext DeviceSeriesResponse(false, error = json?.optString("error") ?: "REQUEST_FAILED")
          }

          val tsJson = json.optJSONArray("ts") ?: JSONArray()
          val ts = mutableListOf<String>()
          for (i in 0 until tsJson.length()) ts.add(tsJson.optString(i))

          val seriesObj = json.optJSONObject("series")
          val series = mutableMapOf<String, List<Float>>()
          if (seriesObj != null) {
            val keys = seriesObj.keys()
            while (keys.hasNext()) {
              val k = keys.next()
              val arr = seriesObj.optJSONArray(k) ?: JSONArray()
              val values = ArrayList<Float>(arr.length())
              for (i in 0 until arr.length()) values.add(arr.optDouble(i, 0.0).toFloat())
              series[k] = values
            }
          }

          return@withContext DeviceSeriesResponse(true, ts = ts, series = series)
        }
      } catch (_: Exception) {
        return@withContext DeviceSeriesResponse(false, error = "NETWORK_ERROR")
      }
    }

  suspend fun listAutomationHistory(userId: String, kind: String): HistorySummaryResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/history/automations?kind=" + kind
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
          return@withContext HistorySummaryResponse(false, kind = kind, error = json?.optString("error") ?: "REQUEST_FAILED")
        }

        val itemsJson = json.optJSONArray("items") ?: JSONArray()
        val items = mutableListOf<HistorySummaryItem>()
        for (i in 0 until itemsJson.length()) {
          val it = itemsJson.optJSONObject(i) ?: continue
          items.add(
            HistorySummaryItem(
              id = it.optString("id", ""),
              name = it.optString("name", ""),
              lastTs = if (it.has("lastTs") && !it.isNull("lastTs")) it.optString("lastTs") else null,
              count = it.optInt("count", 0),
            )
          )
        }

        return@withContext HistorySummaryResponse(true, kind = json.optString("kind", kind), items = items)
      }
    } catch (_: Exception) {
      return@withContext HistorySummaryResponse(false, kind = kind, error = "NETWORK_ERROR")
    }
  }

  suspend fun getAutomationEvents(userId: String, kind: String, id: String): HistoryEventsResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/history/automations/" + id + "/events?kind=" + kind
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
          return@withContext HistoryEventsResponse(false, kind = kind, id = id, name = null, events = emptyList(), error = json?.optString("error") ?: "REQUEST_FAILED")
        }

        val eventsJson = json.optJSONArray("events") ?: JSONArray()
        val events = mutableListOf<String>()
        for (i in 0 until eventsJson.length()) events.add(eventsJson.optString(i))

        return@withContext HistoryEventsResponse(
          true,
          kind = json.optString("kind", kind),
          id = json.optString("id", id),
          name = if (json.has("name") && !json.isNull("name")) json.optString("name") else null,
          events = events,
        )
      }
    } catch (_: Exception) {
      return@withContext HistoryEventsResponse(false, kind = kind, id = id, name = null, events = emptyList(), error = "NETWORK_ERROR")
    }
  }
}
