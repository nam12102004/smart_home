package com.example.myapplication

import android.content.Intent
import android.os.Bundle
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class AuthActivity : AppCompatActivity() {
  private lateinit var store: AuthStore

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    setContentView(R.layout.activity_auth)
    ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.main)) { v, insets ->
      val systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
      v.setPadding(systemBars.left, systemBars.top, systemBars.right, systemBars.bottom)
      insets
    }

    store = AuthStore(this)

    // Simple (no-security) login state
    if (store.isLoggedIn()) {
      goMain()
    } else {
      showLogin()
    }
  }

  private fun showLogin() {
    supportFragmentManager.beginTransaction()
      .replace(R.id.auth_container, LoginFragment())
      .commit()
  }

  fun showRegister() {
    supportFragmentManager.beginTransaction()
      .replace(R.id.auth_container, RegisterFragment())
      .addToBackStack(null)
      .commit()
  }

  fun onAuthSuccess(email: String) {
    store.save("", email)
    goMain()
  }

  fun onAuthSuccess(userId: String, email: String) {
    store.save(userId, email)
    goMain()
  }

  private fun goMain() {
    startActivity(Intent(this, MainActivity::class.java))
    finish()
  }
}
