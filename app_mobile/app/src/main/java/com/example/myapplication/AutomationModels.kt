package com.example.myapplication

data class AutomationConditionDto(
  val deviceId: String,
  val sensorKey: String,
  val op: String,
  val value: Any?,
)

data class AutomationStepDto(
  val kind: String = "control",

  // control
  val deviceId: String? = null,
  val controlKey: String? = null,
  val value: Boolean? = null,
  val delayMs: Long = 0L,
  val durationMs: Long = 0L,

  // notify
  val title: String? = null,
  val body: String? = null,
)

data class AutomationPlanDto(
  val id: String,
  val name: String,
  val enabled: Boolean,
  val priority: Int,
  val repeatMode: String,
  val conditions: List<AutomationConditionDto>,
  val steps: List<AutomationStepDto>,
)

data class AutomationListResponse(
  val ok: Boolean,
  val items: List<AutomationPlanDto>,
  val error: String? = null,
)

data class AutomationItemResponse(
  val ok: Boolean,
  val item: AutomationPlanDto? = null,
  val error: String? = null,
)

data class ScheduleStepDto(
  val deviceId: String,
  val controlKey: String,
  val value: Boolean,
  val delayMs: Long,
  val durationMs: Long,
)

data class ScheduleDto(
  val id: String,
  val name: String,
  val enabled: Boolean,
  val priority: Int,
  val type: String,
  val timeOfDay: String?,
  val daysOfWeek: List<Int>,
  val runAt: String?,
  val nextRunAt: String?,
  val steps: List<ScheduleStepDto>,
)

data class ScheduleListResponse(
  val ok: Boolean,
  val items: List<ScheduleDto>,
  val error: String? = null,
)

data class ScheduleItemResponse(
  val ok: Boolean,
  val item: ScheduleDto? = null,
  val error: String? = null,
)
