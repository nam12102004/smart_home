package com.example.myapplication

import android.app.AlertDialog
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.Toast
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import androidx.fragment.app.Fragment
import com.google.android.material.switchmaterial.SwitchMaterial
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class HomeFragment : Fragment() {
  private val api = DeviceApi()
  private val roomApi = RoomApi()
  private lateinit var store: AuthStore
  private lateinit var adapter: DeviceAdapter
  private var warnedMissingUser = false

  private var rooms: List<RoomDto> = emptyList()
  private var devices: List<DeviceDto> = emptyList()

  private var houseExpanded = false
  private val expandedRooms = mutableSetOf<String>()

  override fun onCreateView(
    inflater: LayoutInflater,
    container: ViewGroup?,
    savedInstanceState: Bundle?
  ): View = inflater.inflate(R.layout.fragment_home, container, false)

  override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
    store = AuthStore(requireContext())

    adapter = DeviceAdapter(
      onDelete = { deviceId -> unlinkDevice(deviceId) },
      onSetControl = { deviceId, controlKey, value -> setControl(deviceId, controlKey, value) },
    )

    val rv = view.findViewById<RecyclerView>(R.id.rv_devices)
    rv.layoutManager = LinearLayoutManager(requireContext())
    rv.adapter = adapter

    view.findViewById<View>(R.id.btn_add_device).setOnClickListener {
      showConnectDialog()
    }

    val btnAddRoom = view.findViewById<ImageView>(R.id.btn_add_room)
    val houseArrow = view.findViewById<ImageView>(R.id.img_house_arrow)
    btnAddRoom.setOnClickListener { showCreateRoomDialog() }
    houseArrow.setOnClickListener {
      houseExpanded = !houseExpanded
      renderRooms(view)
    }

    // Periodically refresh so expanded metrics stay current.
    viewLifecycleOwner.lifecycleScope.launch {
      viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
        while (true) {
          refreshAll(view)
          delay(2000)
        }
      }
    }
  }

  private fun requireUserIdOrToast(): String? {
    val userId = store.getUserId()
    if (userId.isNullOrBlank()) {
      if (!warnedMissingUser) {
        warnedMissingUser = true
        Toast.makeText(requireContext(), "Thiếu userId, hãy đăng nhập lại", Toast.LENGTH_SHORT).show()
      }
      return null
    }
    return userId
  }

  private fun refreshAll(root: View) {
    val userId = requireUserIdOrToast() ?: return
    viewLifecycleOwner.lifecycleScope.launch {
      val devRes = api.listDevices(userId)
      if (devRes.ok) {
        devices = devRes.devices
        adapter.submit(devRes.devices)
      }

      val roomRes = roomApi.listRooms(userId)
      if (roomRes.ok) {
        rooms = roomRes.rooms
      }

      renderRooms(root)
    }
  }

  private fun renderRooms(root: View) {
    val container = root.findViewById<LinearLayout>(R.id.rooms_container)
    val houseArrow = root.findViewById<ImageView>(R.id.img_house_arrow)

    container.visibility = if (houseExpanded) View.VISIBLE else View.GONE
    houseArrow.setImageResource(
      if (houseExpanded) android.R.drawable.arrow_up_float else android.R.drawable.arrow_down_float
    )

    container.removeAllViews()
    if (!houseExpanded) return

    val inflater = LayoutInflater.from(requireContext())

    // group devices by roomId
    val devicesByRoom = devices
      .filter { !it.roomId.isNullOrBlank() }
      .groupBy { it.roomId ?: "" }

    for (room in rooms) {
      val roomView = inflater.inflate(R.layout.item_room, container, false)
      val tvName = roomView.findViewById<android.widget.TextView>(R.id.tv_room_name)
      val btnAddDevice = roomView.findViewById<ImageView>(R.id.btn_add_device_to_room)
      val btnDeleteRoom = roomView.findViewById<ImageView>(R.id.btn_delete_room)
      val arrow = roomView.findViewById<ImageView>(R.id.img_arrow)
      val devContainer = roomView.findViewById<LinearLayout>(R.id.devices_container)

      tvName.text = room.name

      val roomExpanded = expandedRooms.contains(room.id)
      devContainer.visibility = if (roomExpanded) View.VISIBLE else View.GONE
      arrow.setImageResource(
        if (roomExpanded) android.R.drawable.arrow_up_float else android.R.drawable.arrow_down_float
      )

      arrow.setOnClickListener {
        if (expandedRooms.contains(room.id)) expandedRooms.remove(room.id) else expandedRooms.add(room.id)
        renderRooms(root)
      }

      btnAddDevice.setOnClickListener {
        showAddDeviceToRoomDialog(room)
      }

      btnDeleteRoom.setOnClickListener {
        confirmDeleteRoom(room)
      }

      if (roomExpanded) {
        val list = devicesByRoom[room.id] ?: emptyList()
        for (d in list) {
          val dv = inflater.inflate(R.layout.item_room_device, devContainer, false)
          val name = dv.findViewById<android.widget.TextView>(R.id.tv_name)
          val btnRemove = dv.findViewById<ImageView>(R.id.btn_remove)
          val dArrow = dv.findViewById<ImageView>(R.id.img_arrow)
          val metrics = dv.findViewById<LinearLayout>(R.id.metrics_container)
          val controls = dv.findViewById<LinearLayout>(R.id.controls_container)

          name.text = d.name

          val expanded = (dArrow.tag as? Boolean) ?: false
          metrics.visibility = if (expanded) View.VISIBLE else View.GONE
          controls.visibility = if (expanded) View.VISIBLE else View.GONE
          dArrow.setImageResource(
            if (expanded) android.R.drawable.arrow_up_float else android.R.drawable.arrow_down_float
          )

          dArrow.setOnClickListener {
            val nowExp = !((dArrow.tag as? Boolean) ?: false)
            dArrow.tag = nowExp
            dArrow.setImageResource(
              if (nowExp) android.R.drawable.arrow_up_float else android.R.drawable.arrow_down_float
            )
            metrics.visibility = if (nowExp) View.VISIBLE else View.GONE
            controls.visibility = if (nowExp) View.VISIBLE else View.GONE
            if (nowExp) {
              bindMetrics(metrics, d)
              bindControls(controls, d)
            } else {
              metrics.removeAllViews()
              controls.removeAllViews()
            }
          }

          btnRemove.setOnClickListener {
            removeDeviceFromRoom(room, d)
          }

          // default collapsed
          metrics.removeAllViews()
          controls.removeAllViews()

          devContainer.addView(dv)
        }
      }

      container.addView(roomView)
    }
  }

  private fun confirmDeleteRoom(room: RoomDto) {
    AlertDialog.Builder(requireContext())
      .setTitle("Xóa phòng")
      .setMessage("Xóa phòng '${room.name}'? Thiết bị sẽ được gỡ khỏi phòng này.")
      .setNegativeButton("Hủy", null)
      .setPositiveButton("Xóa") { _, _ ->
        deleteRoom(room)
      }
      .show()
  }

  private fun deleteRoom(room: RoomDto) {
    val userId = requireUserIdOrToast() ?: return
    viewLifecycleOwner.lifecycleScope.launch {
      val ok = roomApi.deleteRoom(userId, room.id)
      if (!ok) {
        Toast.makeText(requireContext(), "Xóa phòng thất bại", Toast.LENGTH_SHORT).show()
        return@launch
      }
      expandedRooms.remove(room.id)
      rooms = rooms.filter { it.id != room.id }
      refreshAll(requireView())
      houseExpanded = true
    }
  }

  private fun showCreateRoomDialog() {
    val input = EditText(requireContext())
    input.hint = "Tên phòng"

    AlertDialog.Builder(requireContext())
      .setTitle("Thêm phòng")
      .setView(input)
      .setNegativeButton("Hủy", null)
      .setPositiveButton("Tạo") { _, _ ->
        val name = input.text?.toString()?.trim().orEmpty()
        if (name.isBlank()) return@setPositiveButton
        createRoom(name)
      }
      .show()
  }

  private fun createRoom(name: String) {
    val userId = requireUserIdOrToast() ?: return
    viewLifecycleOwner.lifecycleScope.launch {
      val res = roomApi.createRoom(userId, name)
      if (!res.ok || res.room == null) {
        Toast.makeText(requireContext(), res.error ?: "Tạo phòng thất bại", Toast.LENGTH_SHORT).show()
        return@launch
      }
      rooms = listOf(res.room) + rooms
      houseExpanded = true
      renderRooms(requireView())
    }
  }

  private fun showAddDeviceToRoomDialog(room: RoomDto) {
    val userId = requireUserIdOrToast() ?: return
    if (devices.isEmpty()) {
      Toast.makeText(requireContext(), "Chưa có thiết bị trong danh sách", Toast.LENGTH_SHORT).show()
      return
    }

    val labels = devices.map {
      val state = (it.state ?: if (it.isOnline) "online" else "offline").lowercase()
      val stateLabel = when (state) {
        "banned" -> "BANNED"
        "online" -> "ONLINE"
        else -> "OFFLINE"
      }
      val roomInfo = if (!it.roomName.isNullOrBlank()) " • ${it.roomName}" else ""
      "${it.name} • $stateLabel$roomInfo"
    }.toTypedArray()

    AlertDialog.Builder(requireContext())
      .setTitle("Thêm thiết bị vào phòng: ${room.name}")
      .setItems(labels) { _, which ->
        val d = devices.getOrNull(which) ?: return@setItems
        viewLifecycleOwner.lifecycleScope.launch {
          val ok = roomApi.addDeviceToRoom(userId, room.id, d.id)
          if (!ok) {
            Toast.makeText(requireContext(), "Thêm thất bại", Toast.LENGTH_SHORT).show()
            return@launch
          }
          // refresh to update room assignment
          refreshAll(requireView())
          expandedRooms.add(room.id)
          houseExpanded = true
        }
      }
      .setNegativeButton("Hủy", null)
      .show()
  }

  private fun removeDeviceFromRoom(room: RoomDto, device: DeviceDto) {
    val userId = requireUserIdOrToast() ?: return
    viewLifecycleOwner.lifecycleScope.launch {
      val ok = roomApi.removeDeviceFromRoom(userId, room.id, device.id)
      if (!ok) {
        Toast.makeText(requireContext(), "Xóa khỏi phòng thất bại", Toast.LENGTH_SHORT).show()
        return@launch
      }
      refreshAll(requireView())
      expandedRooms.add(room.id)
      houseExpanded = true
    }
  }

  private fun bindMetrics(container: LinearLayout, device: DeviceDto) {
    container.removeAllViews()

    val status = device.currentStatus
    val rows = mutableListOf<Pair<String, String>>()

    val orderedKeys = device.sensors
      .filter { it.isEnabled }
      .map { it.key }
      .filter { status.containsKey(it) }

    if (orderedKeys.isNotEmpty()) {
      for (k in orderedKeys) rows.add(k to (status[k] ?: ""))
    } else {
      for ((k, v) in status.entries) if (v.isNotBlank()) rows.add(k to v)
    }

    val inflater = LayoutInflater.from(container.context)
    for ((key, value) in rows) {
      val row = inflater.inflate(R.layout.item_metric_row, container, false)
      val tvLabel = row.findViewById<android.widget.TextView>(R.id.tv_label)
      val tvValue = row.findViewById<android.widget.TextView>(R.id.tv_value)

      val def = device.sensors.firstOrNull { it.key == key }
      val label = def?.label?.takeIf { it.isNotBlank() } ?: key
      val unit = def?.unit?.takeIf { it.isNotBlank() }
      tvLabel.text = label
      tvValue.text = if (unit != null) "$value $unit" else value
      container.addView(row)
    }
  }

  private fun bindControls(container: LinearLayout, device: DeviceDto) {
    container.removeAllViews()

    val controls = device.controls.filter { it.isEnabled }
    if (controls.isEmpty()) return

    val inflater = LayoutInflater.from(container.context)
    for (c in controls) {
      val row = inflater.inflate(R.layout.item_control_toggle, container, false)
      val tvLabel = row.findViewById<android.widget.TextView>(R.id.tv_label)
      val sw = row.findViewById<SwitchMaterial>(R.id.sw_toggle)

      val key = c.key
      val labelBase = c.label?.takeIf { it.isNotBlank() } ?: key
      val isOn = device.currentStatus[key] == "true"

      tvLabel.text = if (key == "servo") {
        // Servo as door: true=open, false=closed
        "$labelBase (${if (isOn) "MỞ" else "ĐÓNG"})"
      } else {
        labelBase
      }

      sw.setOnCheckedChangeListener(null)
      sw.isChecked = isOn
      sw.setOnCheckedChangeListener { _, checked ->
        setControl(device.id, key, checked)
      }

      container.addView(row)
    }
  }

  private fun showConnectDialog() {
    val input = EditText(requireContext())
    input.hint = "Mã kết nối"

    AlertDialog.Builder(requireContext())
      .setTitle("Nhập mã kết nối")
      .setView(input)
      .setNegativeButton("Hủy", null)
      .setPositiveButton("Kết nối") { _, _ ->
        val code = input.text?.toString()?.trim().orEmpty()
        if (code.isBlank()) return@setPositiveButton
        connectDevice(code)
      }
      .show()
  }

  private fun connectDevice(code: String) {
    val userId = requireUserIdOrToast() ?: return
    viewLifecycleOwner.lifecycleScope.launch {
      val res = api.connectDevice(userId, code)
      if (!res.ok || res.device == null) {
        Toast.makeText(requireContext(), res.error ?: "Kết nối thất bại", Toast.LENGTH_SHORT).show()
        return@launch
      }

      adapter.addOrUpdate(res.device)
    }
  }

  private fun unlinkDevice(deviceId: String) {
    val userId = requireUserIdOrToast() ?: return
    viewLifecycleOwner.lifecycleScope.launch {
      val ok = api.unlinkDevice(userId, deviceId)
      if (ok) {
        adapter.remove(deviceId)
      } else {
        Toast.makeText(requireContext(), "Xóa thất bại", Toast.LENGTH_SHORT).show()
      }
    }
  }

  private fun setControl(deviceId: String, controlKey: String, value: Boolean) {
    val userId = requireUserIdOrToast() ?: return
    viewLifecycleOwner.lifecycleScope.launch {
      val res = if (controlKey == "led") {
        api.setLed(userId, deviceId, value)
      } else {
        api.setControl(userId, deviceId, controlKey, value)
      }
      if (!res.ok || res.device == null) {
        Toast.makeText(requireContext(), res.error ?: "Điều khiển thất bại", Toast.LENGTH_SHORT).show()
        return@launch
      }

      adapter.addOrUpdate(res.device)
    }
  }
}
