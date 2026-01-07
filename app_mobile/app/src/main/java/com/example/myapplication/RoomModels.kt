package com.example.myapplication

data class RoomDto(
  val id: String,
  val name: String,
)

data class RoomListResponse(
  val ok: Boolean,
  val rooms: List<RoomDto> = emptyList(),
  val error: String? = null,
)

data class RoomResponse(
  val ok: Boolean,
  val room: RoomDto? = null,
  val error: String? = null,
)
