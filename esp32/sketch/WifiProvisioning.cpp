#include "WifiProvisioning.h"

static String htmlPage(const String& body) {
  return String(
    "<!doctype html><html><head><meta charset='utf-8'>"
    "<meta name='viewport' content='width=device-width, initial-scale=1'>"
    "<title>ESP32 WiFi Setup</title>"
    "</head><body style='font-family:sans-serif;max-width:560px;margin:24px auto;padding:0 12px'>"
  ) + body + "</body></html>";
}

WifiProvisioning::WifiProvisioning(const char* apSsid, const char* apPassword, uint8_t dnsPort)
  : _apSsid(apSsid), _apPassword(apPassword), _dnsPort(dnsPort), _web(80), _provisioning(false), _pendingConnect(false) {}

void WifiProvisioning::begin() {
  WiFi.mode(WIFI_MODE_NULL);
  delay(50);

  loadSaved();

  if (_savedSsid.length() > 0) {
    if (!connectSta(15000)) {
      startApPortal();
    }
  } else {
    startApPortal();
  }
}

void WifiProvisioning::loop() {
  if (_provisioning) {
    _dns.processNextRequest();
    _web.handleClient();

    if (_pendingConnect) {
      _pendingConnect = false;
      if (!connectSta(15000)) {
        // stays in AP
      }
    }
    delay(5);
    return;
  }

  if (WiFi.status() != WL_CONNECTED) {
    if (!connectSta(15000)) {
      startApPortal();
    }
  }
}

bool WifiProvisioning::isProvisioning() const { return _provisioning; }

bool WifiProvisioning::isWifiConnected() const { return WiFi.status() == WL_CONNECTED; }

void WifiProvisioning::loadSaved() {
  _prefs.begin("wifi", true);
  _savedSsid = _prefs.getString("ssid", "");
  _savedPass = _prefs.getString("pass", "");
  _prefs.end();
}

void WifiProvisioning::startApPortal() {
  _provisioning = true;

  WiFi.disconnect(true);
  delay(100);
  WiFi.mode(WIFI_AP);
  WiFi.softAP(_apSsid, _apPassword);
  delay(200);

  IPAddress apIP = WiFi.softAPIP();
  _dns.start(_dnsPort, "*", apIP);

  _web.on("/", HTTP_GET, [this]() { handleRoot(); });
  _web.on("/save", HTTP_POST, [this]() { handleSave(); });
  _web.onNotFound([this]() { handleNotFound(); });
  _web.begin();

  Serial.println("[WIFI] Provisioning AP started");
  Serial.print("[WIFI] AP SSID: ");
  Serial.println(_apSsid);
  Serial.print("[WIFI] AP IP: ");
  Serial.println(apIP);
}

bool WifiProvisioning::connectSta(uint32_t timeoutMs) {
  if (_savedSsid.length() == 0) return false;

  _provisioning = false;
  _dns.stop();
  _web.stop();

  WiFi.mode(WIFI_STA);
  WiFi.begin(_savedSsid.c_str(), _savedPass.c_str());

  Serial.print("[WIFI] Connecting to: ");
  Serial.println(_savedSsid);

  uint32_t start = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - start) < timeoutMs) {
    delay(300);
    Serial.print('.');
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("[WIFI] Connected. IP: ");
    Serial.println(WiFi.localIP());
    return true;
  }

  Serial.println("[WIFI] Connect failed");
  WiFi.disconnect(true);
  delay(200);
  return false;
}

void WifiProvisioning::handleRoot() {
  String body;
  body += "<h2>ESP32 WiFi Setup</h2>";
  body += "<p>Nhập WiFi để ESP32 kết nối Internet và gửi dữ liệu MQTT.</p>";
  body += "<form method='POST' action='/save'>";
  body += "<div><label>WiFi SSID</label><br><input name='ssid' style='width:100%;padding:10px' required></div>";
  body += "<div style='margin-top:10px'><label>WiFi Password</label><br><input name='pass' type='password' style='width:100%;padding:10px'></div>";
  body += "<button style='margin-top:14px;padding:10px 14px'>Lưu & Kết nối</button>";
  body += "</form>";

  _web.send(200, "text/html", htmlPage(body));
}

void WifiProvisioning::handleSave() {
  String ssid = _web.hasArg("ssid") ? _web.arg("ssid") : "";
  String pass = _web.hasArg("pass") ? _web.arg("pass") : "";
  ssid.trim();

  if (ssid.length() == 0) {
    _web.send(400, "text/html", htmlPage("<p>SSID không hợp lệ.</p><a href='/'>Quay lại</a>"));
    return;
  }

  _prefs.begin("wifi", false);
  _prefs.putString("ssid", ssid);
  _prefs.putString("pass", pass);
  _prefs.end();

  _savedSsid = ssid;
  _savedPass = pass;

  _web.send(200, "text/html", htmlPage("<p>Đã lưu. ESP32 sẽ thử kết nối WiFi...</p>"));
  _pendingConnect = true;
}

void WifiProvisioning::handleNotFound() {
  _web.sendHeader("Location", String("http://") + WiFi.softAPIP().toString() + "/", true);
  _web.send(302, "text/plain", "");
}
