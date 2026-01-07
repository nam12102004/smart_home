#include <Arduino.h>

#include "config.h"
#include "DeviceId.h"
#include "DeviceIdentity.h"
#include "WifiProvisioning.h"
#include "MqttTelemetry.h"
#include "LedControl.h"
#include "CommandSubscriber.h"

WifiProvisioning wifiProv(AP_SSID, AP_PASSWORD, DNS_PORT);
MqttTelemetry mqttClient(MQTT_HOST, MQTT_PORT);

// ===== Pin mapping (as requested) =====
#define SERVO_PIN 5
#define BUZZER_PIN 18
#define LED_PIN 19

static const uint8_t SERVO_CHANNEL = 0;
static const uint16_t SERVO_FREQ_HZ = 50;
static const uint8_t SERVO_RES_BITS = 16;

static bool buzzerOn = false;
static bool servoOpen = false;

static void servoWriteDuty(uint32_t duty) {
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
  ledcWrite(SERVO_PIN, duty);
#else
  ledcWrite(SERVO_CHANNEL, duty);
#endif
}

static void servoWriteAngle(uint16_t angle) {
  if (angle > 180) angle = 180;

  const uint32_t periodUs = 1000000UL / SERVO_FREQ_HZ; // 20,000us
  const uint32_t pulseMinUs = 500;
  const uint32_t pulseMaxUs = 2500;
  uint32_t pulseUs = pulseMinUs + ((pulseMaxUs - pulseMinUs) * (uint32_t)angle) / 180UL;

  uint32_t maxDuty = (1UL << SERVO_RES_BITS) - 1;
  uint32_t duty = (pulseUs * maxDuty) / periodUs;
  servoWriteDuty(duty);
}

static void servoBegin() {
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
  ledcAttach(SERVO_PIN, SERVO_FREQ_HZ, SERVO_RES_BITS);
#else
  ledcSetup(SERVO_CHANNEL, SERVO_FREQ_HZ, SERVO_RES_BITS);
  ledcAttachPin(SERVO_PIN, SERVO_CHANNEL);
#endif
  servoWriteAngle(0);
}

void buzzerSet(bool on) {
  buzzerOn = on;
  digitalWrite(BUZZER_PIN, buzzerOn ? HIGH : LOW);
  Serial.print("[BUZZER] GPIO");
  Serial.print(BUZZER_PIN);
  Serial.print(" = ");
  Serial.println(buzzerOn ? "ON" : "OFF");
}

bool buzzerIsOn() {
  return buzzerOn;
}

void servoSetOpen(bool open) {
  servoOpen = open;
  // 2 trạng thái: mở 90 độ, đóng về 0 độ
  servoWriteAngle(servoOpen ? 90 : 0);
  Serial.print("[SERVO] GPIO");
  Serial.print(SERVO_PIN);
  Serial.print(" = ");
  Serial.println(servoOpen ? "OPEN(90)" : "CLOSE(0)");
}

bool servoIsOpen() {
  return servoOpen;
}

static unsigned long lastPublishAt = 0;

static bool publishTelemetry() {
  String payload = String("{\"deviceId\":\"") + stableDeviceId() +
                   "\",\"deviceName\":\"" + deviceName() +
                   "\",\"connectCode\":\"" + connectCode() +
                   "\",\"led\":" + String(ledIsOn() ? "true" : "false") +
                   ",\"buzzer\":" + String(buzzerIsOn() ? "true" : "false") +
                   ",\"servo\":" + String(servoIsOpen() ? "true" : "false") + "}";

  String topic = telemetryTopic();
  bool ok = mqttClient.publishJson(topic, payload);
  if (ok) {
    Serial.print("[PUB] ");
    Serial.print(topic);
    Serial.print(" -> ");
    Serial.println(payload);
  } else {
    Serial.println("[PUB] failed");
  }
  return ok;
}

void setup() {
  Serial.begin(115200);
  delay(200);

  ledControlBegin(LED_PIN);

  pinMode(BUZZER_PIN, OUTPUT);
  buzzerSet(false);

  servoBegin();
  servoSetOpen(false);

  deviceIdentityBegin();
  wifiProv.begin();
  mqttClient.begin();

  commandSubscriberBegin(&mqttClient);

  Serial.print("[DEVICE] chipId: ");
  Serial.println(deviceId());
  Serial.print("[DEVICE] stableId: ");
  Serial.println(stableDeviceId());
  Serial.print("[DEVICE] name: ");
  Serial.println(deviceName());
  Serial.print("[MQTT] topic: ");
  Serial.println(telemetryTopic());
}

void loop() {
  wifiProv.loop();

  if (!wifiProv.isWifiConnected()) {
    delay(10);
    return;
  }

  mqttClient.loop();

  commandSubscriberLoop();

  unsigned long now = millis();
  if (now - lastPublishAt < PUBLISH_EVERY_MS) return;
  lastPublishAt = now;

  publishTelemetry();
}
