#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>

#include <functional>

class MqttTelemetry {
public:
  MqttTelemetry(const char* host, uint16_t port);

  void begin();
  void loop();

  bool connected();
  bool publishJson(const String& topic, const String& payload);

  
  bool subscribe(const String& topic);

  void setMessageHandler(std::function<void(const String& topic, const String& payload)> handler);

private:
  void ensureConnected();

  const char* _host;
  uint16_t _port;

  WiFiClient _wifi;
  PubSubClient _mqtt;

  std::function<void(const String& topic, const String& payload)> _handler;
};
