package com.example.myapplication

import android.content.Context

class AuthStore(context: Context) {
  private val prefs = context.getSharedPreferences("auth", Context.MODE_PRIVATE)

  fun save(userId: String, email: String) {
    prefs.edit()
      .putString("user_id", userId)
      .putString("email", email)
      .putBoolean("logged_in", true)
      .apply()
  }

  fun isLoggedIn(): Boolean = prefs.getBoolean("logged_in", false)

  fun getEmail(): String? = prefs.getString("email", null)

  fun getUserId(): String? = prefs.getString("user_id", null)

  fun clear() {
    prefs.edit().clear().apply()
  }
}
