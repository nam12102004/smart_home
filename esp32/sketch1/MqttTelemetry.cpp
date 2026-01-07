#include <PubSubClient.h>

#include "MqttTelemetry.h"
#include "DeviceId.h"
#include "DeviceIdentity.h"

MqttTelemetry::MqttTelemetry(const char* host, uint16_t port)
  : _host(host), _port(port), _mqtt(_wifi) {}

void MqttTelemetry::begin() {
  _mqtt.setServer(_host, _port);

  _mqtt.setBufferSize(1024);

  _mqtt.setCallback([this](char* topic, byte* payload, unsigned int length) {
    if (!_handler) return;

    String t = String(topic);
    String p;
    p.reserve(length + 1);
    for (unsigned int i = 0; i < length; i++) {
      p += (char)payload[i];
    }

    _handler(t, p);
  });
}

void MqttTelemetry::loop() {
  ensureConnected();
  _mqtt.loop();
}

bool MqttTelemetry::connected() {
  return _mqtt.connected();
}

void MqttTelemetry::ensureConnected() {
  if (WiFi.status() != WL_CONNECTED) return;
  if (_mqtt.connected()) return;

  // Ensure identity is initialized before building MQTT clientId
  deviceIdentityBegin();

  String cid = String("esp32-") + stableDeviceId();
  Serial.print("[MQTT] Connecting to ");
  Serial.print(_host);
  Serial.print(":");
  Serial.print(_port);
  Serial.print(" ... ");

  bool ok = _mqtt.connect(cid.c_str());
  Serial.println(ok ? "OK" : "FAIL");
}

bool MqttTelemetry::publishJson(const String& topic, const String& payload) {
  if (WiFi.status() != WL_CONNECTED) return false;
  ensureConnected();
  if (!_mqtt.connected()) return false;

  return _mqtt.publish(topic.c_str(), payload.c_str());
}

bool MqttTelemetry::subscribe(const String& topic) {
  if (WiFi.status() != WL_CONNECTED) return false;
  ensureConnected();
  if (!_mqtt.connected()) return false;
  return _mqtt.subscribe(topic.c_str());
}

void MqttTelemetry::setMessageHandler(std::function<void(const String& topic, const String& payload)> handler) {
  _handler = handler;
}
