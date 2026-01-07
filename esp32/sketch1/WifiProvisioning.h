#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <Preferences.h>

class WifiProvisioning {
public:
  WifiProvisioning(const char* apSsid, const char* apPassword, uint8_t dnsPort);

  void begin();
  void loop();

  bool isProvisioning() const;
  bool isWifiConnected() const;

private:
  void loadSaved();
  void startApPortal();
  bool connectSta(uint32_t timeoutMs);

  void handleRoot();
  void handleSave();
  void handleNotFound();

  const char* _apSsid;
  const char* _apPassword;
  uint8_t _dnsPort;

  Preferences _prefs;
  WebServer _web;
  DNSServer _dns;

  bool _provisioning;
  String _savedSsid;
  String _savedPass;
  bool _pendingConnect;
};
