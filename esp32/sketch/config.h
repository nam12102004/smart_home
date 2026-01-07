#pragma once
// ===== Provisioning AP =====
static const char* AP_SSID = "ESP32-SETUP";
static const char* AP_PASSWORD = "12345678"; // >= 8
static const byte DNS_PORT = 53;

// ===== MQTT (public broker) =====
static const char* MQTT_HOST = "broker.hivemq.com";
static const uint16_t MQTT_PORT = 1883;
static const char* MQTT_BASE_TOPIC = "projectIII/esp32";

static const unsigned long PUBLISH_EVERY_MS = 1000;
