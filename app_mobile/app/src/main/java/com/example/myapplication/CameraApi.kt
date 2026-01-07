package com.example.myapplication

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject

class CameraApi(
  private val baseUrl: String = ServerConfig.BASE_URL,
  private val client: OkHttpClient = OkHttpClient(),
) {
  private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

  fun liveUrl(connectCode: String): String = baseUrl.trimEnd('/') + "/api/cameras/" + connectCode.trim() + "/live"

  fun downloadUrl(videoId: String): String = baseUrl.trimEnd('/') + "/api/cameras/videos/" + videoId.trim() + "/download"

  suspend fun registerCamera(connectCode: String, name: String?): CameraRegisterResult = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/cameras/register"
      val payload = JSONObject()
        .put("connectCode", connectCode)
        .put("name", name ?: "")
      val body = payload.toString().toRequestBody(jsonMediaType)

      val req = Request.Builder()
        .url(url)
        .post(body)
        .build()

      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()

        val ok = resp.isSuccessful && (json?.optBoolean("ok", false) == true)
        if (!ok) {
          return@withContext CameraRegisterResult(false, null, json?.optString("message") ?: "REQUEST_FAILED")
        }

        val camJson = json?.optJSONObject("camera")
        val cam = if (camJson != null) parseCamera(camJson) else null
        return@withContext CameraRegisterResult(true, cam, null)
      }
    } catch (_: Exception) {
      return@withContext CameraRegisterResult(false, null, "NETWORK_ERROR")
    }
  }

  suspend fun getCameraVideos(connectCode: String, limit: Int = 50): CameraVideosResult = withContext(Dispatchers.IO) {
    try {
      val code = connectCode.trim()
      val url = baseUrl.trimEnd('/') + "/api/cameras/" + code + "/videos?limit=" + limit

      val req = Request.Builder()
        .url(url)
        .get()
        .build()

      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()

        val ok = resp.isSuccessful
        if (!ok) {
          return@withContext CameraVideosResult(false, null, emptyList(), json?.optString("message") ?: "REQUEST_FAILED")
        }

        val camJson = json?.optJSONObject("camera")
        val cam = if (camJson != null) parseCamera(camJson) else null

        val arr = json?.optJSONArray("videos") ?: JSONArray()
        val videos = mutableListOf<VideoDto>()
        for (i in 0 until arr.length()) {
          val v = arr.optJSONObject(i) ?: continue
          videos.add(parseVideo(v))
        }

        return@withContext CameraVideosResult(true, cam, videos, null)
      }
    } catch (_: Exception) {
      return@withContext CameraVideosResult(false, null, emptyList(), "NETWORK_ERROR")
    }
  }

  suspend fun getVideoFrames(videoId: String): VideoFramesResult = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/cameras/videos/" + videoId.trim() + "/frames"
      val req = Request.Builder().url(url).get().build()

      client.newCall(req).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()

        if (!resp.isSuccessful) {
          return@withContext VideoFramesResult(false, 0, false, json?.optString("message") ?: "REQUEST_FAILED")
        }

        val frameCount = json?.optInt("frameCount", 0) ?: 0
        val isRecording = json?.optBoolean("isRecording", false) ?: false
        return@withContext VideoFramesResult(true, frameCount, isRecording, null)
      }
    } catch (_: Exception) {
      return@withContext VideoFramesResult(false, 0, false, "NETWORK_ERROR")
    }
  }

  suspend fun getFrameBitmap(videoId: String, frameIndex: Int): Bitmap? = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + "/api/cameras/videos/" + videoId.trim() + "/frame?i=" + frameIndex
      val req = Request.Builder().url(url).get().build()

      client.newCall(req).execute().use { resp ->
        if (!resp.isSuccessful) return@withContext null
        val bytes = resp.body?.bytes() ?: return@withContext null
        return@withContext BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
      }
    } catch (_: Exception) {
      return@withContext null
    }
  }

  private fun parseCamera(o: JSONObject): CameraInfoDto {
    val id = if (o.has("_id")) o.optString("_id") else o.optString("id")
    val lastSeenAt = if (o.has("lastSeenAt") && !o.isNull("lastSeenAt")) o.optString("lastSeenAt") else null
    return CameraInfoDto(
      id = id,
      name = o.optString("name", ""),
      connectCode = o.optString("connectCode", ""),
      lastSeenAt = lastSeenAt,
    )
  }

  private fun parseVideo(o: JSONObject): VideoDto {
    val id = if (o.has("_id")) o.optString("_id") else o.optString("id")
    val startedAt = if (o.has("clipStartedAt") && !o.isNull("clipStartedAt")) o.optString("clipStartedAt") else null
    val endedAt = if (o.has("clipEndedAt") && !o.isNull("clipEndedAt")) o.optString("clipEndedAt") else null
    val size = if (o.has("sizeBytes") && !o.isNull("sizeBytes")) o.optLong("sizeBytes") else null
    val isRecording = o.optBoolean("isRecording", endedAt == null)
    return VideoDto(
      id = id,
      clipStartedAt = startedAt,
      clipEndedAt = endedAt,
      sizeBytes = size,
      isRecording = isRecording,
    )
  }
}
