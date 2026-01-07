#include "DeviceIdentity.h"

#include <Preferences.h>

#include "config.h"
#include "DeviceId.h"

namespace {
Preferences prefs;
String cachedName;
String cachedDeviceId;
bool started = false;

String defaultName() {
  return String("Device-Sensor-") + cachedDeviceId;
}
} // namespace

void deviceIdentityBegin() {
  if (started) return;
  started = true;

  prefs.begin("projectIII", false);

  cachedDeviceId = prefs.getString("deviceId", "");
  if (cachedDeviceId.length() == 0) {
    cachedDeviceId = deviceId();
    prefs.putString("deviceId", cachedDeviceId);
  }

  cachedName = prefs.getString("deviceName", "");
  if (cachedName.length() == 0) {
    cachedName = defaultName();
    prefs.putString("deviceName", cachedName);
  }
}

String deviceName() {
  if (!started) deviceIdentityBegin();
  return cachedName;
}

String stableDeviceId() {
  if (!started) deviceIdentityBegin();
  return cachedDeviceId;
}

String telemetryTopic() {
  if (!started) deviceIdentityBegin();
  return String(MQTT_BASE_TOPIC) + "/" + cachedDeviceId + "/telemetry";
}

String connectCode() {
  return String("12345");
}
