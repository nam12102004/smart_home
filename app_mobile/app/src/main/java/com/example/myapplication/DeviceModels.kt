package com.example.myapplication

data class SensorDef(
  val key: String,
  val label: String?,
  val unit: String?,
  val dataType: String? = null,
  val isEnabled: Boolean = true,
)

data class ControlDef(
  val key: String,
  val label: String?,
  val dataType: String? = null,
  val isEnabled: Boolean = true,
)

data class DeviceDto(
  val id: String,
  val name: String,
  val sensors: List<SensorDef>,
  val controls: List<ControlDef>,
  val currentStatus: Map<String, String>,
  val isOnline: Boolean,
  val state: String? = null,
  val lastSeenAt: String?,
  val roomId: String? = null,
  val roomName: String? = null,
)

data class DeviceListResponse(
  val ok: Boolean,
  val devices: List<DeviceDto>,
  val error: String? = null,
)

data class DeviceResponse(
  val ok: Boolean,
  val device: DeviceDto?,
  val error: String? = null,
)
