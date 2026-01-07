#pragma once

#include <Arduino.h>

namespace camcfg {

struct CameraConfig {
  String ssid;
  String pass;
  String cameraName;
  String connectCode;
  String serverBaseUrl; // e.g. http://192.168.1.10:80 or https://xxxx.ngrok-free.app
};

void begin();
bool load(CameraConfig &out);
void save(const CameraConfig &cfg);

// If there is no config saved yet, seed it from cam_user_config.h
// (compile-time constants) and mark it as seeded.
bool seedFromUserConfigIfEmpty();

String buildClipUrl(const CameraConfig &cfg);

} // namespace camcfg
