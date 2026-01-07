#include "CommandSubscriber.h"

#include "MqttTelemetry.h"
#include "DeviceIdentity.h"
#include "LedControl.h"
#include "config.h"

namespace {
MqttTelemetry* mqttClient = nullptr;
bool subscribedCmd = false;

String commandTopic() {
  return String(MQTT_BASE_TOPIC) + "/" + stableDeviceId() + "/command";
}

bool isLedCommand(const String& payload) {
 
  return payload.indexOf("\"key\":\"led\"") >= 0 || payload.indexOf("\"key\": \"led\"") >= 0;
}

void handleCommand(const String& topic, const String& payload) {
  Serial.print("[CMD] ");
  Serial.print(topic);
  Serial.print(" -> ");
  Serial.println(payload);

  if (!isLedCommand(payload)) return;

  if (payload.indexOf("\"value\":true") >= 0) {
    ledSet(true);
  } else if (payload.indexOf("\"value\":false") >= 0) {
    ledSet(false);
  }
}
} 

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
