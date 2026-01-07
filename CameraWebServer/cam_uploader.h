#pragma once

#include <Arduino.h>

#include "cam_config.h"

namespace camupload {

enum class UploadResult {
  Ok,
  InvalidUrl,
  ConnectFailed,
  WriteFailed,
  CaptureFailed,
};

UploadResult uploadClipOnce(const camcfg::CameraConfig &cfg, uint32_t clipMaxMs, uint32_t frameIntervalMs);

} // namespace camupload
