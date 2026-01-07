#include "cam_uploader.h"

#include "esp_camera.h"

#include <WiFi.h>
#include <WiFiClientSecure.h>

#include "cam_constants.h"
#include "cam_http_chunked.h"
#include "cam_url.h"
#include "cam_config.h"

namespace camupload {

static bool sendMultipartStreamHeader(WiFiClient &client, const camurl::ParsedUrl &u, const camcfg::CameraConfig &cfg) {
  String hdr;
  hdr += "POST " + u.path + " HTTP/1.1\r\n";
  hdr += "Host: " + u.host + "\r\n";
  hdr += "User-Agent: ESP32-CAM\r\n";
  hdr += "Connection: close\r\n";
  hdr += "Transfer-Encoding: chunked\r\n";
  hdr += String("Content-Type: multipart/x-mixed-replace; boundary=") + CAM_MJPEG_BOUNDARY + "\r\n";
  if (cfg.cameraName.length() > 0) {
    hdr += "X-Camera-Name: " + cfg.cameraName + "\r\n";
  }
  hdr += "\r\n";
  client.print(hdr);
  return true;
}

template <typename ClientT>
static UploadResult streamFrames(ClientT &client, uint32_t clipMaxMs, uint32_t frameIntervalMs) {
  uint32_t clipStart = millis();

  while ((millis() - clipStart) < clipMaxMs && WiFi.status() == WL_CONNECTED) {
    camera_fb_t *fb = esp_camera_fb_get();
    if (!fb) {
      Serial.println("[UPLOAD] Frame capture failed");
      delay(200);
      continue;
    }

    String part;
    part += "--";
    part += CAM_MJPEG_BOUNDARY;
    part += "\r\n";
    part += "Content-Type: image/jpeg\r\n";
    part += "Content-Length: " + String((unsigned)fb->len) + "\r\n";
    part += "\r\n";

    bool ok = true;
    ok = ok && camchunk::writeChunkStr(client, part);
    ok = ok && camchunk::writeChunk(client, fb->buf, fb->len);
    ok = ok && camchunk::writeChunkStr(client, "\r\n");

    esp_camera_fb_return(fb);

    if (!ok) {
      Serial.println("[UPLOAD] Write failed; ending clip");
      return UploadResult::WriteFailed;
    }

    delay(frameIntervalMs);
  }

  camchunk::writeChunkStr(client, String("--") + CAM_MJPEG_BOUNDARY + "--\r\n");
  camchunk::finishChunked(client);
  return UploadResult::Ok;
}

UploadResult uploadClipOnce(const camcfg::CameraConfig &cfg, uint32_t clipMaxMs, uint32_t frameIntervalMs) {
  const String clipUrl = camcfg::buildClipUrl(cfg);
  camurl::ParsedUrl u = camurl::parseUrl(clipUrl);
  if (!u.ok) {
    Serial.println("[UPLOAD] Invalid clipUrl");
    return UploadResult::InvalidUrl;
  }

  Serial.print("[UPLOAD] Posting MJPEG clip to ");
  Serial.print(u.host);
  Serial.print(":");
  Serial.print(u.port);
  Serial.println(u.path);

  if (u.https) {
    WiFiClientSecure client;
    client.setInsecure();
    if (!client.connect(u.host.c_str(), u.port)) {
      Serial.println("[UPLOAD] HTTPS connect failed");
      delay(1000);
      return UploadResult::ConnectFailed;
    }

    sendMultipartStreamHeader(client, u, cfg);
    UploadResult r = streamFrames(client, clipMaxMs, frameIntervalMs);
    client.stop();
    Serial.println("[UPLOAD] Clip finished");
    delay(250);
    return r;
  }

  WiFiClient client;
  if (!client.connect(u.host.c_str(), u.port)) {
    Serial.println("[UPLOAD] HTTP connect failed");
    delay(1000);
    return UploadResult::ConnectFailed;
  }

  sendMultipartStreamHeader(client, u, cfg);
  UploadResult r = streamFrames(client, clipMaxMs, frameIntervalMs);
  client.stop();
  Serial.println("[UPLOAD] Clip finished");
  delay(250);
  return r;
}

} // namespace camupload
