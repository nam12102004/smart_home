#include "cam_config.h"

#include <Preferences.h>

#include "cam_constants.h"
#include "cam_user_config.h"

namespace camcfg {

static Preferences prefs;
static bool started = false;

void begin() {
  if (started) return;
  prefs.begin(CAM_PREF_NS, false);
  started = true;
}

bool load(CameraConfig &out) {
  begin();
  out.ssid = prefs.getString("ssid", "");
  out.pass = prefs.getString("pass", "");
  out.cameraName = prefs.getString("name", "");
  out.connectCode = prefs.getString("connectCode", "");
  out.serverBaseUrl = prefs.getString("serverBaseUrl", "");

  if (out.ssid.length() == 0) return false;
  return true;
}

void save(const CameraConfig &cfg) {
  begin();
  prefs.putString("ssid", cfg.ssid);
  prefs.putString("pass", cfg.pass);
  prefs.putString("name", cfg.cameraName);
  prefs.putString("connectCode", cfg.connectCode);
  prefs.putString("serverBaseUrl", cfg.serverBaseUrl);
}

bool seedFromUserConfigIfEmpty() {
  begin();
  if (!CAM_SEED_CONFIG_ON_BOOT) return false;

  const bool alreadySeeded = prefs.getBool("seeded", false);
  if (alreadySeeded) return false;

  const String existingSsid = prefs.getString("ssid", "");
  if (existingSsid.length() > 0) {
    prefs.putBool("seeded", true);
    return false;
  }

  CameraConfig cfg;
  cfg.ssid = String(CAM_WIFI_SSID);
  cfg.pass = String(CAM_WIFI_PASS);
  cfg.cameraName = String(CAM_CAMERA_NAME);
  cfg.connectCode = String(CAM_CONNECT_CODE);
  cfg.serverBaseUrl = String(CAM_SERVER_BASE_URL);

  cfg.ssid.trim();
  cfg.pass.trim();
  cfg.cameraName.trim();
  cfg.connectCode.trim();
  cfg.serverBaseUrl.trim();

  if (cfg.ssid.length() == 0) {
    // Do not mark seeded; user hasn't configured yet.
    return false;
  }

  save(cfg);
  prefs.putBool("seeded", true);
  return true;
}

String buildClipUrl(const CameraConfig &cfg) {
  String base = cfg.serverBaseUrl;
  base.trim();
  if (base.endsWith("/")) base.remove(base.length() - 1);

  String code = cfg.connectCode;
  code.trim();

  if (base.length() == 0 || code.length() == 0) return "";
  return base + "/api/cameras/" + code + "/clips";
}

} // namespace camcfg
