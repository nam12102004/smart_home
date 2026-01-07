package com.example.myapplication

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject

data class AuthUser(val id: String, val email: String)

data class AuthResponse(val ok: Boolean, val user: AuthUser?, val error: String?)

class AuthApi(
  private val baseUrl: String = ServerConfig.BASE_URL,
  private val client: OkHttpClient = OkHttpClient(),
) {
  private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

  suspend fun login(email: String, password: String): AuthResponse =
    postJson(
      "/api/auth/login",
      JSONObject().put("email", email).put("password", password)
    )

  suspend fun register(email: String, password: String, displayName: String): AuthResponse =
    postJson(
      "/api/auth/register",
      JSONObject()
        .put("email", email)
        .put("password", password)
        .put("displayName", displayName)
    )

  private suspend fun postJson(path: String, payload: JSONObject): AuthResponse = withContext(Dispatchers.IO) {
    try {
      val url = baseUrl.trimEnd('/') + path
      val body = payload.toString().toRequestBody(jsonMediaType)
      val request = Request.Builder()
        .url(url)
        .post(body)
        .build()

      client.newCall(request).execute().use { resp ->
        val text = resp.body?.string() ?: ""
        val json = runCatching { JSONObject(text) }.getOrNull()

        val ok = resp.isSuccessful && json?.optBoolean("ok", false) == true
        if (!ok) {
          return@withContext AuthResponse(false, null, json?.optString("error") ?: "AUTH_FAILED")
        }

        val userJson = json.optJSONObject("user")
        val user = if (userJson != null) AuthUser(
          id = userJson.optString("id", ""),
          email = userJson.optString("email", ""),
        ) else null

        return@withContext AuthResponse(true, user, null)
      }
    } catch (_: Exception) {
      return@withContext AuthResponse(false, null, "NETWORK_ERROR")
    }
  }
}
