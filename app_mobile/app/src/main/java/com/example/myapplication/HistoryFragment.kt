package com.example.myapplication

import android.app.AlertDialog
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.Toast
import androidx.fragment.app.Fragment
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.button.MaterialButton
import com.google.android.material.button.MaterialButtonToggleGroup
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class HistoryFragment : Fragment() {
  private val deviceApi = DeviceApi()
  private val historyApi = HistoryApi()
  private lateinit var store: AuthStore

  private enum class Mode { DEVICE, AUTOMATION }
  private var mode: Mode = Mode.DEVICE

  private lateinit var modeToggle: MaterialButtonToggleGroup
  private lateinit var devicePanel: View
  private lateinit var automationPanel: View

  private lateinit var devicePickRecycler: RecyclerView
  private lateinit var devicePickAdapter: DevicePickAdapter
  private lateinit var chartsContainer: LinearLayout

  private lateinit var kindToggle: MaterialButtonToggleGroup
  private lateinit var historyRecycler: RecyclerView
  private lateinit var historyAdapter: HistoryAdapter

  private var devices: List<DeviceDto> = emptyList()
  private var selectedDeviceId: String? = null

  private var kind: String = "automation" // automation|schedule

  override fun onCreateView(
    inflater: LayoutInflater,
    container: ViewGroup?,
    savedInstanceState: Bundle?
  ): View = inflater.inflate(R.layout.fragment_history, container, false)

  override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
    store = AuthStore(requireContext())

    modeToggle = view.findViewById(R.id.modeToggle)
    devicePanel = view.findViewById(R.id.devicePanel)
    automationPanel = view.findViewById(R.id.automationPanel)

    devicePickRecycler = view.findViewById(R.id.rvDevicePick)
    devicePickAdapter = DevicePickAdapter(onPick = { d ->
      selectedDeviceId = d.id
    })
    devicePickRecycler.layoutManager = LinearLayoutManager(requireContext())
    devicePickRecycler.adapter = devicePickAdapter
    chartsContainer = view.findViewById(R.id.chartsContainer)

    kindToggle = view.findViewById(R.id.kindToggle)
    historyRecycler = view.findViewById(R.id.rvHistory)

    historyAdapter = HistoryAdapter(onClick = { item -> openEvents(item) })
    historyRecycler.layoutManager = LinearLayoutManager(requireContext())
    historyRecycler.adapter = historyAdapter

    view.findViewById<MaterialButton>(R.id.btnDevice).isChecked = true
    setMode(Mode.DEVICE)

    modeToggle.addOnButtonCheckedListener { _, checkedId, isChecked ->
      if (!isChecked) return@addOnButtonCheckedListener
      when (checkedId) {
        R.id.btnDevice -> setMode(Mode.DEVICE)
        R.id.btnAutomation -> setMode(Mode.AUTOMATION)
      }
    }

    view.findViewById<MaterialButton>(R.id.btnPlanHistory).isChecked = true
    setKind("automation")

    kindToggle.addOnButtonCheckedListener { _, checkedId, isChecked ->
      if (!isChecked) return@addOnButtonCheckedListener
      when (checkedId) {
        R.id.btnPlanHistory -> setKind("automation")
        R.id.btnScheduleHistory -> setKind("schedule")
      }
    }

    // polling loop
    viewLifecycleOwner.lifecycleScope.launch {
      viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
        while (true) {
          if (mode == Mode.DEVICE) {
            refreshDevicesOnce()
            refreshDeviceSeriesOnce()
          } else {
            refreshHistorySummaryOnce()
          }
          delay(1000)
        }
      }
    }
  }

  private fun requireUserIdOrToast(): String? {
    val userId = store.getUserId()
    if (userId.isNullOrBlank()) {
      Toast.makeText(requireContext(), "Thiếu userId, hãy đăng nhập lại", Toast.LENGTH_SHORT).show()
      return null
    }
    return userId
  }

  private fun setMode(m: Mode) {
    mode = m
    devicePanel.visibility = if (m == Mode.DEVICE) View.VISIBLE else View.GONE
    automationPanel.visibility = if (m == Mode.AUTOMATION) View.VISIBLE else View.GONE
  }

  private fun setKind(k: String) {
    kind = k
  }

  private fun refreshDevicesOnce() {
    val userId = requireUserIdOrToast() ?: return
    viewLifecycleOwner.lifecycleScope.launch {
      val res = deviceApi.listDevices(userId)
      if (!res.ok) return@launch

      devices = res.devices
      if (devices.isEmpty()) {
        selectedDeviceId = null
        devicePickAdapter.submit(emptyList(), null)
        chartsContainer.removeAllViews()
        return@launch
      }

      // keep selection
      val current = selectedDeviceId
      val idx = if (current != null) devices.indexOfFirst { it.id == current } else -1
      if (selectedDeviceId == null) selectedDeviceId = devices[if (idx >= 0) idx else 0].id

      devicePickAdapter.submit(devices, selectedDeviceId)
    }
  }

  private fun refreshDeviceSeriesOnce() {
    val userId = requireUserIdOrToast() ?: return
    val deviceId = selectedDeviceId ?: return

    viewLifecycleOwner.lifecycleScope.launch {
      val res = historyApi.getDeviceSeries(userId, deviceId, minutes = 10, intervalSec = 1)
      if (!res.ok) return@launch

      chartsContainer.removeAllViews()

      // One chart per key
      val keys = res.series.keys.sorted()
      val inflater = LayoutInflater.from(requireContext())

      for (key in keys) {
        val card = inflater.inflate(R.layout.item_chart, chartsContainer, false)
        val tv = card.findViewById<android.widget.TextView>(R.id.tvTitle)
        val chart = card.findViewById<LineChartView>(R.id.chart)
        tv.text = key

        val values = res.series[key] ?: emptyList()
        chart.setSeries(values)

        chartsContainer.addView(card)
      }

      if (keys.isEmpty()) {
        // no series yet
        val tv = android.widget.TextView(requireContext())
        tv.text = "Chưa có dữ liệu (10 phút gần nhất)"
        chartsContainer.addView(tv)
      }
    }
  }

  private fun refreshHistorySummaryOnce() {
    val userId = requireUserIdOrToast() ?: return
    viewLifecycleOwner.lifecycleScope.launch {
      val res = historyApi.listAutomationHistory(userId, kind)
      if (!res.ok) return@launch
      historyAdapter.submit(res.items)
    }
  }

  private fun openEvents(item: HistorySummaryItem) {
    val userId = requireUserIdOrToast() ?: return
    viewLifecycleOwner.lifecycleScope.launch {
      val res = historyApi.getAutomationEvents(userId, kind, item.id)
      if (!res.ok) return@launch

      val times = if (res.events.isNotEmpty()) res.events.joinToString("\n") else "(Chưa có lịch sử)"
      AlertDialog.Builder(requireContext())
        .setTitle(res.name ?: item.name)
        .setMessage(times)
        .setPositiveButton("Đóng", null)
        .show()
    }
  }
}
