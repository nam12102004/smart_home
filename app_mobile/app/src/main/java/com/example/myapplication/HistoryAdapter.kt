package com.example.myapplication

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView

class HistoryAdapter(
  private val onClick: (HistorySummaryItem) -> Unit,
) : RecyclerView.Adapter<HistoryAdapter.VH>() {

  private val items = mutableListOf<HistorySummaryItem>()

  fun submit(list: List<HistorySummaryItem>) {
    items.clear()
    items.addAll(list)
    notifyDataSetChanged()
  }

  override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
    val v = LayoutInflater.from(parent.context).inflate(R.layout.item_history_summary, parent, false)
    return VH(v)
  }

  override fun getItemCount(): Int = items.size

  override fun onBindViewHolder(holder: VH, position: Int) {
    val item = items[position]
    holder.name.text = item.name
    val meta = "Lần gần nhất: ${item.lastTs ?: "-"} • Tổng: ${item.count}"
    holder.meta.text = meta

    holder.card.setOnClickListener { _ -> onClick(item) }
  }

  class VH(v: View) : RecyclerView.ViewHolder(v) {
    val card: View = v.findViewById(R.id.card)
    val name: TextView = v.findViewById(R.id.tvName)
    val meta: TextView = v.findViewById(R.id.tvMeta)
  }
}
