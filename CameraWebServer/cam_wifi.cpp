#include "cam_wifi.h"

#include <WiFi.h>

namespace camwifi {

bool connectWifiWithTimeout(const camcfg::CameraConfig &cfg, uint32_t timeoutMs) {
  if (cfg.ssid.length() == 0) return false;

  Serial.print("[WIFI] Connecting to '");
  Serial.print(cfg.ssid);
  Serial.println("'...");

  WiFi.mode(WIFI_STA);
  WiFi.begin(cfg.ssid.c_str(), cfg.pass.c_str());

  uint32_t startMs = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - startMs) < timeoutMs) {
    delay(250);
    Serial.print(".");
  }
  Serial.println();
  return WiFi.status() == WL_CONNECTED;
}

} // namespace camwifi
