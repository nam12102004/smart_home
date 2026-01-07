package com.example.myapplication

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView

class SavedCameraAdapter(
  private val onSelect: (SavedCamera) -> Unit,
  private val onRemove: (SavedCamera) -> Unit,
) : RecyclerView.Adapter<SavedCameraAdapter.VH>() {

  private val items = mutableListOf<SavedCamera>()
  private var selectedCode: String? = null

  fun submit(list: List<SavedCamera>, selectedConnectCode: String?) {
    items.clear()
    items.addAll(list)
    selectedCode = selectedConnectCode
    notifyDataSetChanged()
  }

  override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
    val v = LayoutInflater.from(parent.context).inflate(R.layout.item_camera, parent, false)
    return VH(v)
  }

  override fun getItemCount(): Int = items.size

  override fun onBindViewHolder(holder: VH, position: Int) {
    val c = items[position]
    val isSelected = selectedCode != null && selectedCode.equals(c.connectCode, ignoreCase = true)

    holder.name.text = c.name?.takeIf { it.isNotBlank() } ?: "Camera"
    holder.code.text = c.connectCode
    holder.state.text = if (isSelected) "SELECTED" else ""

    holder.btnRemove.setOnClickListener { onRemove(c) }
    holder.card.setOnClickListener { onSelect(c) }
  }

  class VH(v: View) : RecyclerView.ViewHolder(v) {
    val card: View = v.findViewById(R.id.card)
    val name: TextView = v.findViewById(R.id.tv_name)
    val code: TextView = v.findViewById(R.id.tv_code)
    val state: TextView = v.findViewById(R.id.tv_state)
    val btnRemove: Button = v.findViewById(R.id.btn_remove)
  }
}

class VideoAdapter(
  private val onView: (VideoDto) -> Unit,
  private val onDownload: (VideoDto) -> Unit,
) : RecyclerView.Adapter<VideoAdapter.VH>() {

  private val items = mutableListOf<VideoDto>()

  fun submit(list: List<VideoDto>) {
    items.clear()
    items.addAll(list)
    notifyDataSetChanged()
  }

  override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
    val v = LayoutInflater.from(parent.context).inflate(R.layout.item_camera_video, parent, false)
    return VH(v)
  }

  override fun getItemCount(): Int = items.size

  override fun onBindViewHolder(holder: VH, position: Int) {
    val v = items[position]

    holder.title.text = "Start: ${formatIsoShort(v.clipStartedAt)}"
    holder.subtitle.text = if (v.isRecording || v.clipEndedAt == null) {
      "Recording..."
    } else {
      "End: ${formatIsoShort(v.clipEndedAt)}"
    }

    val kb = if (v.sizeBytes != null) (v.sizeBytes / 1024) else null
    holder.size.text = if (kb != null) "${kb} KB" else "-"

    holder.btnView.setOnClickListener { onView(v) }

    val canDownload = !v.isRecording && v.clipEndedAt != null
    holder.btnDownload.isEnabled = canDownload
    holder.btnDownload.alpha = if (canDownload) 1f else 0.5f
    holder.btnDownload.setOnClickListener { if (canDownload) onDownload(v) }
  }

  class VH(v: View) : RecyclerView.ViewHolder(v) {
    val title: TextView = v.findViewById(R.id.tv_title)
    val subtitle: TextView = v.findViewById(R.id.tv_subtitle)
    val size: TextView = v.findViewById(R.id.tv_size)
    val btnView: Button = v.findViewById(R.id.btn_view)
    val btnDownload: Button = v.findViewById(R.id.btn_download)
  }
}

fun formatIsoShort(s: String?): String {
  if (s.isNullOrBlank()) return "-"
  // Keep it robust: if parsing fails, return original.
  return try {
    val inst = java.time.Instant.parse(s)
    val fmt = java.time.format.DateTimeFormatter.ofPattern("dd/MM HH:mm:ss")
      .withZone(java.time.ZoneId.systemDefault())
    fmt.format(inst)
  } catch (_: Exception) {
    s
  }
}
