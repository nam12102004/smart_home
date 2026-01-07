package com.example.myapplication

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView

class DevicePickAdapter(
  private val onPick: (DeviceDto) -> Unit,
) : RecyclerView.Adapter<DevicePickAdapter.VH>() {

  private val items = mutableListOf<DeviceDto>()
  private var selectedId: String? = null

  fun submit(list: List<DeviceDto>, selectedDeviceId: String?) {
    items.clear()
    items.addAll(list)
    selectedId = selectedDeviceId
    notifyDataSetChanged()
  }

  override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
    val v = LayoutInflater.from(parent.context).inflate(R.layout.item_device_pick, parent, false)
    return VH(v)
  }

  override fun getItemCount(): Int = items.size

  override fun onBindViewHolder(holder: VH, position: Int) {
    val d = items[position]

    holder.name.text = d.name

    val state = (d.state ?: if (d.isOnline) "online" else "offline").lowercase()
    holder.state.text = when (state) {
      "banned" -> "BANNED"
      "online" -> "ONLINE"
      else -> "OFFLINE"
    }

    holder.card.alpha = if (d.id == selectedId) 1.0f else 0.65f

    holder.card.setOnClickListener {
      selectedId = d.id
      notifyDataSetChanged()
      onPick(d)
    }
  }

  class VH(v: View) : RecyclerView.ViewHolder(v) {
    val card: View = v.findViewById(R.id.card)
    val name: TextView = v.findViewById(R.id.tv_name)
    val state: TextView = v.findViewById(R.id.tv_state)
  }
}
