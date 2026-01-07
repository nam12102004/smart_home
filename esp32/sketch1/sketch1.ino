#include <Arduino.h>
#include <SPI.h>
#include <MFRC522.h>
#include <DHT.h>

#include "config.h"
#include "DeviceId.h"
#include "DeviceIdentity.h"
#include "WifiProvisioning.h"
#include "MqttTelemetry.h"
#include "LedControl.h"
#include "CommandSubscriber.h"

WifiProvisioning wifiProv(AP_SSID, AP_PASSWORD, DNS_PORT);
MqttTelemetry mqttClient(MQTT_HOST, MQTT_PORT);

/* ====== RFID MFRC522 ====== */
#define SS_PIN 5
#define RST_PIN 22
MFRC522 mfrc522(SS_PIN, RST_PIN);

/* ====== PIR ====== */
#define PIR_PIN 27

/* ====== DHT11 ====== */
#define DHTPIN 4
#define DHTTYPE DHT11
DHT dht(DHTPIN, DHTTYPE);

/* ====== MQ-2 & Light (ADC) ====== */
#define MQ2_ADC 34
#define LIGHT_ADC 35

static unsigned long lastPublishAt = 0;

static String currentRfidUid = "0";
static unsigned long lastRfidPublishAt = 0;
static unsigned long lastRfidScanAt = 0;
static bool rfidPending = false;
static unsigned long lastRfidRetryAt = 0;

static String uidToHexCompact(const MFRC522::Uid& uid) {
  String out;
  out.reserve(uid.size * 2);
  for (byte i = 0; i < uid.size; i++) {
    byte b = uid.uidByte[i];
    if (b < 0x10) out += "0";
    out += String(b, HEX);
  }
  out.toUpperCase();
  return out;
}

static String jsonEscape(const String& input) {
  String out;
  out.reserve(input.length() + 8);
  for (size_t i = 0; i < input.length(); i++) {
    char c = input[i];
    if (c == '\\') out += "\\\\";
    else if (c == '"') out += "\\\"";
    else if (c == '\n') out += "\\n";
    else if (c == '\r') out += "\\r";
    else if (c == '\t') out += "\\t";
    else out += c;
  }
  return out;
}

static bool publishTelemetry(bool includeRfid, const String& rfidUid) {
  int pirState = digitalRead(PIR_PIN);
  bool pir = (pirState == HIGH);

  float temp = dht.readTemperature();
  float hum = dht.readHumidity();

  int mq2Adc = analogRead(MQ2_ADC);
  int lightAdc = analogRead(LIGHT_ADC);
  float lightPercent = (lightAdc / 4095.0f) * 100.0f;

  String payload = String("{\"deviceId\":\"") + jsonEscape(stableDeviceId()) +
                   "\",\"deviceName\":\"" + jsonEscape(deviceName()) +
                   "\",\"connectCode\":\"" + jsonEscape(connectCode()) +
                   "\",\"led\":" + String(ledIsOn() ? "true" : "false") +
                   ",\"pir\":" + String(pir ? "true" : "false") +
                   ",\"mq2Adc\":" + String(mq2Adc) +
                   ",\"lightAdc\":" + String(lightAdc) +
                   ",\"lightPercent\":" + String(lightPercent, 1);

  if (!isnan(temp)) payload += String(",\"temperature\":") + String(temp, 2);
  if (!isnan(hum)) payload += String(",\"humidity\":") + String(hum, 2);

  payload += String(",\"rfidUid\":\"") + jsonEscape(rfidUid) + "\"";

  payload += "}";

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

  ledControlBegin(2);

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

  SPI.begin(18, 19, 23, SS_PIN);
  mfrc522.PCD_Init();

  Serial.println("[RFID] MFRC522 version:");
  mfrc522.PCD_DumpVersionToSerial();
  byte ver = mfrc522.PCD_ReadRegister(mfrc522.VersionReg);
  if (ver == 0x00 || ver == 0xFF) {
    Serial.println("[RFID] WARNING: No MFRC522 detected (check wiring/power/SPI pins)");
  }

  /* PIR */
  pinMode(PIR_PIN, INPUT);

  /* DHT11 */
  dht.begin();

  /* ADC ESP32 */
  analogReadResolution(12); // 0 - 4095
}

void loop() {
  wifiProv.loop();

  if (!wifiProv.isWifiConnected()) {
    delay(10);
    return;
  }

  mqttClient.loop();

  commandSubscriberLoop();


  if (mfrc522.PICC_IsNewCardPresent() && mfrc522.PICC_ReadCardSerial()) {
    String uid = uidToHexCompact(mfrc522.uid);
    unsigned long now = millis();

  
    if (uid != currentRfidUid || (now - lastRfidPublishAt) > 5000) {
      currentRfidUid = uid;
      lastRfidScanAt = now;
      lastRfidPublishAt = now;

      rfidPending = true;
      bool ok = publishTelemetry(true, uid);
      if (ok) rfidPending = false;
    }

    mfrc522.PICC_HaltA();
    mfrc522.PCD_StopCrypto1();
  }

  if (currentRfidUid != "0") {
    unsigned long now2 = millis();
    if (lastRfidScanAt > 0 && (now2 - lastRfidScanAt) >= 10000) {
      currentRfidUid = "0";
    }
  }

  unsigned long now = millis();
  if (now - lastPublishAt < PUBLISH_EVERY_MS) return;
  lastPublishAt = now;


  publishTelemetry(false, currentRfidUid);


  if (rfidPending && currentRfidUid.length() > 0 && (now - lastRfidRetryAt) >= 5000) {
    lastRfidRetryAt = now;
    bool ok = publishTelemetry(true, currentRfidUid);
    if (ok) rfidPending = false;
  }
}
