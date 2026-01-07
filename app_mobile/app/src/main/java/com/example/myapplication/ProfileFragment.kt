package com.example.myapplication

import android.content.Intent
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.TextView
import androidx.fragment.app.Fragment

class ProfileFragment : Fragment() {
  override fun onCreateView(
    inflater: LayoutInflater,
    container: ViewGroup?,
    savedInstanceState: Bundle?
  ): View = inflater.inflate(R.layout.fragment_profile, container, false)

  override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
    val store = AuthStore(requireContext())
    view.findViewById<TextView>(R.id.tv_email)?.text = store.getEmail() ?: ""

    view.findViewById<Button>(R.id.btn_logout).setOnClickListener {
      store.clear()
      startActivity(Intent(requireContext(), AuthActivity::class.java))
      activity?.finish()
    }
  }
}
