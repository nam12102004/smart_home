package com.example.myapplication

data class SavedCamera(
  val connectCode: String,
  val name: String? = null,
)

data class CameraInfoDto(
  val id: String,
  val name: String,
  val connectCode: String,
  val lastSeenAt: String? = null,
)

data class VideoDto(
  val id: String,
  val clipStartedAt: String? = null,
  val clipEndedAt: String? = null,
  val sizeBytes: Long? = null,
  val isRecording: Boolean = false,
)

data class CameraRegisterResult(
  val ok: Boolean,
  val camera: CameraInfoDto? = null,
  val error: String? = null,
)

data class CameraVideosResult(
  val ok: Boolean,
  val camera: CameraInfoDto? = null,
  val videos: List<VideoDto> = emptyList(),
  val error: String? = null,
)

data class VideoFramesResult(
  val ok: Boolean,
  val frameCount: Int = 0,
  val isRecording: Boolean = false,
  val error: String? = null,
)
