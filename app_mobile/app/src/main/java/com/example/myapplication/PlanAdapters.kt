package com.example.myapplication

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.button.MaterialButton
import com.google.android.material.switchmaterial.SwitchMaterial

class PlanAdapter(
  private var items: List<AutomationPlanDto> = emptyList(),
  private val onToggle: (AutomationPlanDto, Boolean) -> Unit,
  private val onDelete: (AutomationPlanDto) -> Unit,
) : RecyclerView.Adapter<PlanAdapter.VH>() {

  class VH(v: View) : RecyclerView.ViewHolder(v) {
    val txtName: TextView = v.findViewById(R.id.txtName)
    val txtMeta: TextView = v.findViewById(R.id.txtMeta)
    val txtSummary: TextView = v.findViewById(R.id.txtSummary)
    val sw: SwitchMaterial = v.findViewById(R.id.switchEnabled)
    val btnDelete: MaterialButton = v.findViewById(R.id.btnDelete)
  }

  override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
    val v = LayoutInflater.from(parent.context).inflate(R.layout.item_plan, parent, false)
    return VH(v)
  }

  override fun getItemCount(): Int = items.size

  override fun onBindViewHolder(holder: VH, position: Int) {
    val item = items[position]
    holder.txtName.text = item.name
    val repeatLabel = when (item.repeatMode) {
      "while_true" -> "khi điều kiện đúng"
      "once" -> "một lần"
      else -> item.repeatMode
    }
    holder.txtMeta.text = "Ưu tiên: ${item.priority} • Lặp: $repeatLabel"

    val cond = item.conditions.joinToString(" ∧ ") { c ->
      "${shortId(c.deviceId)}.${c.sensorKey} ${opLabel(c.op)} ${c.value?.toString() ?: ""}"
    }
    val steps = item.steps.joinToString(" → ") { s ->
      if (s.kind == "notify") {
        val d = s.delayMs / 1000
        val title = (s.title ?: "").ifBlank { "Thông báo" }
        "NOTIFY(\"$title\", d=${d}s)"
      } else {
        val d = s.delayMs / 1000
        val t = if ((s.durationMs) <= 0L) "∞" else "${(s.durationMs) / 1000}s"
        val deviceId = s.deviceId ?: ""
        val controlKey = s.controlKey ?: ""
        val value = s.value ?: false
        "${shortId(deviceId)}.${controlKey}=${value} (d=${d}s,t=${t})"
      }
    }
    holder.txtSummary.text = "NẾU $cond THÌ $steps"

    holder.sw.setOnCheckedChangeListener(null)
    holder.sw.isChecked = item.enabled
    holder.sw.setOnCheckedChangeListener { _, checked ->
      onToggle(item, checked)
    }

    holder.btnDelete.setOnClickListener { onDelete(item) }
  }

  fun submit(newItems: List<AutomationPlanDto>) {
    items = newItems
    notifyDataSetChanged()
  }

  private fun opLabel(op: String): String {
    return when (op.lowercase()) {
      "gte", ">=" -> "≥"
      "lte", "<=" -> "≤"
      "gt", ">" -> ">"
      "lt", "<" -> "<"
      "eq", "==", "=" -> "="
      "neq", "!=", "<>" -> "≠"
      else -> op
    }
  }

  private fun shortId(id: String): String = if (id.length <= 4) id else id.takeLast(4)
}

class ScheduleAdapter(
  private var items: List<ScheduleDto> = emptyList(),
  private val onToggle: (ScheduleDto, Boolean) -> Unit,
  private val onDelete: (ScheduleDto) -> Unit,
) : RecyclerView.Adapter<ScheduleAdapter.VH>() {

  class VH(v: View) : RecyclerView.ViewHolder(v) {
    val txtName: TextView = v.findViewById(R.id.txtName)
    val txtMeta: TextView = v.findViewById(R.id.txtMeta)
    val txtSummary: TextView = v.findViewById(R.id.txtSummary)
    val sw: SwitchMaterial = v.findViewById(R.id.switchEnabled)
    val btnDelete: MaterialButton = v.findViewById(R.id.btnDelete)
  }

  override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
    val v = LayoutInflater.from(parent.context).inflate(R.layout.item_plan, parent, false)
    return VH(v)
  }

  override fun getItemCount(): Int = items.size

  override fun onBindViewHolder(holder: VH, position: Int) {
    val item = items[position]
    holder.txtName.text = item.name
    val whenText = when (item.type) {
      "oneShot" -> {
        val t = item.runAt ?: (item.nextRunAt ?: "")
        if (t.isNotBlank()) "Chạy lúc $t" else "Chạy một lần"
      }
      "weekly" -> {
        val dayNames = item.daysOfWeek.map { dow ->
          when (dow) {
            0 -> "CN"
            1 -> "T2"
            2 -> "T3"
            3 -> "T4"
            4 -> "T5"
            5 -> "T6"
            6 -> "T7"
            else -> dow.toString()
          }
        }.joinToString(",")
        "Hàng tuần ${item.timeOfDay ?: "--:--"} • $dayNames"
      }
      "daily" -> "Hàng ngày ${item.timeOfDay ?: "--:--"}"
      else -> item.timeOfDay ?: "--:--"
    }
    holder.txtMeta.text = "Ưu tiên: ${item.priority} • $whenText"
    val steps = item.steps.joinToString(" → ") { s ->
      val d = s.delayMs / 1000
      val t = if (s.durationMs <= 0L) "∞" else "${s.durationMs / 1000}s"
      "${shortId(s.deviceId)}.${s.controlKey}=${s.value} (d=${d}s,t=${t})"
    }
    holder.txtSummary.text = "THỰC HIỆN $steps"

    holder.sw.setOnCheckedChangeListener(null)
    holder.sw.isChecked = item.enabled
    holder.sw.setOnCheckedChangeListener { _, checked ->
      onToggle(item, checked)
    }

    holder.btnDelete.setOnClickListener { onDelete(item) }
  }

  fun submit(newItems: List<ScheduleDto>) {
    items = newItems
    notifyDataSetChanged()
  }

  private fun shortId(id: String): String = if (id.length <= 4) id else id.takeLast(4)
}
