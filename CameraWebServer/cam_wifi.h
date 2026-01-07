#pragma once

#include <Arduino.h>

#include "cam_config.h"

namespace camwifi {

bool connectWifiWithTimeout(const camcfg::CameraConfig &cfg, uint32_t timeoutMs);

} // namespace camwifi
