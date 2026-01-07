package com.example.myapplication

data class DeviceSeriesResponse(
  val ok: Boolean,
  val ts: List<String> = emptyList(),
  val series: Map<String, List<Float>> = emptyMap(),
  val error: String? = null,
)

data class HistorySummaryItem(
  val id: String,
  val name: String,
  val lastTs: String?,
  val count: Int,
)

data class HistorySummaryResponse(
  val ok: Boolean,
  val kind: String,
  val items: List<HistorySummaryItem> = emptyList(),
  val error: String? = null,
)

data class HistoryEventsResponse(
  val ok: Boolean,
  val kind: String,
  val id: String,
  val name: String?,
  val events: List<String> = emptyList(),
  val error: String? = null,
)
