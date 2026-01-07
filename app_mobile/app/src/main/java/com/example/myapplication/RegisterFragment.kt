package com.example.myapplication

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.ProgressBar
import android.widget.TextView
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch

class RegisterFragment : Fragment() {
  private val api = AuthApi()

  override fun onCreateView(
    inflater: LayoutInflater,
    container: ViewGroup?,
    savedInstanceState: Bundle?
  ): View {
    return inflater.inflate(R.layout.fragment_register, container, false)
  }

  override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
    val displayNameEt = view.findViewById<EditText>(R.id.display_name)
    val emailEt = view.findViewById<EditText>(R.id.email)
    val passEt = view.findViewById<EditText>(R.id.password)
    val btn = view.findViewById<Button>(R.id.btn_register)
    val goLogin = view.findViewById<TextView>(R.id.go_login)
    val errorTv = view.findViewById<TextView>(R.id.error)
    val progress = view.findViewById<ProgressBar>(R.id.progress)

    fun setBusy(busy: Boolean) {
      progress.visibility = if (busy) View.VISIBLE else View.GONE
      btn.isEnabled = !busy
      goLogin.isEnabled = !busy
    }

    goLogin.setOnClickListener {
      activity?.onBackPressedDispatcher?.onBackPressed()
    }

    btn.setOnClickListener {
      errorTv.text = ""
      val displayName = displayNameEt.text?.toString()?.trim().orEmpty()
      val email = emailEt.text?.toString()?.trim().orEmpty()
      val password = passEt.text?.toString().orEmpty()

      setBusy(true)
      lifecycleScope.launch {
        val res = api.register(email, password, displayName)
        setBusy(false)

        if (!res.ok || res.user == null) {
          errorTv.text = res.error ?: "AUTH_FAILED"
          return@launch
        }

        (activity as? AuthActivity)?.onAuthSuccess(res.user.id, res.user.email)
      }
    }
  }
}
