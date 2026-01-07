package com.example.myapplication

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

class CameraStore(context: Context) {
  private val prefs = context.getSharedPreferences("cameras", Context.MODE_PRIVATE)

  fun list(): List<SavedCamera> {
    val raw = prefs.getString("list", null) ?: return emptyList()
    val arr = runCatching { JSONArray(raw) }.getOrNull() ?: return emptyList()
    val out = mutableListOf<SavedCamera>()
    for (i in 0 until arr.length()) {
      val o = arr.optJSONObject(i) ?: continue
      val code = o.optString("connectCode", "").trim()
      if (code.isBlank()) continue
      val name = o.optString("name", "").trim().ifBlank { null }
      out.add(SavedCamera(code, name))
    }
    return out
  }

  fun addOrUpdate(camera: SavedCamera) {
    val code = camera.connectCode.trim()
    if (code.isBlank()) return

    val current = list().toMutableList()
    val idx = current.indexOfFirst { it.connectCode.equals(code, ignoreCase = true) }
    if (idx >= 0) {
      current[idx] = SavedCamera(code, camera.name)
    } else {
      current.add(0, SavedCamera(code, camera.name))
    }

    save(current)
  }

  fun remove(connectCode: String) {
    val code = connectCode.trim()
    if (code.isBlank()) return
    val next = list().filterNot { it.connectCode.equals(code, ignoreCase = true) }
    save(next)
  }

  private fun save(items: List<SavedCamera>) {
    val arr = JSONArray()
    for (c in items) {
      val o = JSONObject()
        .put("connectCode", c.connectCode)
        .put("name", c.name ?: "")
      arr.put(o)
    }
    prefs.edit().putString("list", arr.toString()).apply()
  }
}
