#include "CommandSubscriber.h"

#include "MqttTelemetry.h"
#include "DeviceIdentity.h"
#include "LedControl.h"
#include "config.h"

void buzzerSet(bool on);
void servoSetOpen(bool open);

namespace {
MqttTelemetry* mqttClient = nullptr;
bool subscribedCmd = false;

String commandTopic() {
  return String(MQTT_BASE_TOPIC) + "/" + stableDeviceId() + "/command";
}

bool isLedCommand(const String& payload) {
  return payload.indexOf("\"key\":\"led\"") >= 0 || payload.indexOf("\"key\": \"led\"") >= 0;
}

bool hasKey(const String& payload, const char* key) {
  String a = String("\"key\":\"") + key + "\"";
  String b = String("\"key\": \"") + key + "\"";
  return payload.indexOf(a) >= 0 || payload.indexOf(b) >= 0;
}

bool parseBoolValue(const String& payload, bool* out) {
  if (!out) return false;
  if (payload.indexOf("\"value\":true") >= 0 || payload.indexOf("\"value\": true") >= 0) {
    *out = true;
    return true;
  }
  if (payload.indexOf("\"value\":false") >= 0 || payload.indexOf("\"value\": false") >= 0) {
    *out = false;
    return true;
  }
  return false;
}

void handleCommand(const String& topic, const String& payload) {
  Serial.print("[CMD] ");
  Serial.print(topic);
  Serial.print(" -> ");
  Serial.println(payload);

  bool value = false;
  if (!parseBoolValue(payload, &value)) return;

  if (isLedCommand(payload)) {
    ledSet(value);
    return;
  }

  if (hasKey(payload, "buzzer")) {
    ::buzzerSet(value);
    return;
  }

  if (hasKey(payload, "servo")) {
    ::servoSetOpen(value);
    return;
  }
}
} // namespace

void commandSubscriberBegin(MqttTelemetry* mqtt) {
  mqttClient = mqtt;
  subscribedCmd = false;

  if (mqttClient) {
    mqttClient->setMessageHandler(handleCommand);
  }
}

void commandSubscriberLoop() {
  if (!mqttClient) return;

  if (!subscribedCmd && mqttClient->connected()) {
    subscribedCmd = mqttClient->subscribe(commandTopic());
    if (subscribedCmd) {
      Serial.print("[MQTT] Subscribed cmd: ");
      Serial.println(commandTopic());
    }
  }
}
