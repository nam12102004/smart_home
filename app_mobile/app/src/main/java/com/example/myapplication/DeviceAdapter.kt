package com.example.myapplication

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.switchmaterial.SwitchMaterial

class DeviceAdapter(
  private val onDelete: (String) -> Unit,
  private val onSetControl: (deviceId: String, controlKey: String, value: Boolean) -> Unit,
) : RecyclerView.Adapter<DeviceAdapter.VH>() {

  private val items = mutableListOf<DeviceDto>()
  private val expanded = mutableSetOf<String>()

  fun submit(devices: List<DeviceDto>) {
    items.clear()
    items.addAll(devices)
    notifyDataSetChanged()
  }

  fun addOrUpdate(device: DeviceDto) {
    val idx = items.indexOfFirst { it.id == device.id }
    if (idx >= 0) {
      items[idx] = device
      notifyItemChanged(idx)
    } else {
      items.add(0, device)
      notifyItemInserted(0)
    }
  }

  fun remove(deviceId: String) {
    val idx = items.indexOfFirst { it.id == deviceId }
    if (idx >= 0) {
      expanded.remove(deviceId)
      items.removeAt(idx)
      notifyItemRemoved(idx)
    }
  }

  override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
    val v = LayoutInflater.from(parent.context).inflate(R.layout.item_device, parent, false)
    return VH(v)
  }

  override fun getItemCount(): Int = items.size

  override fun onBindViewHolder(holder: VH, position: Int) {
    val d = items[position]
    val isExpanded = expanded.contains(d.id)

    holder.name.text = d.name

    val state = (d.state ?: if (d.isOnline) "online" else "offline").lowercase()
    holder.state.text = when (state) {
      "banned" -> "BANNED"
      "online" -> "ONLINE"
      else -> "OFFLINE"
    }

    holder.room.visibility = if (!d.roomName.isNullOrBlank()) View.VISIBLE else View.GONE
    holder.room.text = if (!d.roomName.isNullOrBlank()) "Phòng: ${d.roomName}" else ""
    holder.arrow.setImageResource(
      if (isExpanded) android.R.drawable.arrow_up_float else android.R.drawable.arrow_down_float
    )

    holder.metrics.visibility = if (isExpanded) View.VISIBLE else View.GONE
    holder.controls.visibility = if (isExpanded) View.VISIBLE else View.GONE
    holder.btnDelete.visibility = if (isExpanded) View.VISIBLE else View.GONE

    if (isExpanded) {
      bindMetrics(holder.metrics, d)
      bindControls(holder.controls, d)
    } else {
      holder.metrics.removeAllViews()
      holder.controls.removeAllViews()
    }

    holder.card.setOnClickListener {
      if (expanded.contains(d.id)) expanded.remove(d.id) else expanded.add(d.id)
      notifyItemChanged(position)
    }

    holder.btnDelete.setOnClickListener {
      onDelete(d.id)
    }
  }

  private fun bindMetrics(container: LinearLayout, device: DeviceDto) {
    container.removeAllViews()

    // Render only metrics that exist on the server (currentStatus), ordered by sensors definition when possible.
    val rows = mutableListOf<Pair<String, String>>()

    val status = device.currentStatus

    val orderedKeys = device.sensors
      .filter { it.isEnabled }
      .map { it.key }
      .filter { status.containsKey(it) }

    if (orderedKeys.isNotEmpty()) {
      for (k in orderedKeys) {
        rows.add(k to (status[k] ?: ""))
      }
    } else {
      for ((k, v) in status.entries) {
        if (v.isNotBlank()) rows.add(k to v)
      }
    }

    val inflater = LayoutInflater.from(container.context)

    for ((key, value) in rows) {
      val row = inflater.inflate(R.layout.item_metric_row, container, false)
      val tvLabel = row.findViewById<TextView>(R.id.tv_label)
      val tvValue = row.findViewById<TextView>(R.id.tv_value)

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
      val tvLabel = row.findViewById<TextView>(R.id.tv_label)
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
        onSetControl(device.id, key, checked)
      }

      container.addView(row)
    }
  }

  class VH(v: View) : RecyclerView.ViewHolder(v) {
    val card: View = v.findViewById(R.id.card)
    val name: TextView = v.findViewById(R.id.tv_name)
    val state: TextView = v.findViewById(R.id.tv_state)
    val room: TextView = v.findViewById(R.id.tv_room)
    val arrow: ImageView = v.findViewById(R.id.img_arrow)
    val metrics: LinearLayout = v.findViewById(R.id.metrics_container)
    val controls: LinearLayout = v.findViewById(R.id.controls_container)
    val btnDelete: Button = v.findViewById(R.id.btn_delete)
  }
}
