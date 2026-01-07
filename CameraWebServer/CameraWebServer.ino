#include "esp_camera.h"
#include <WiFi.h>

#include "cam_config.h"
#include "cam_constants.h"
#include "cam_uploader.h"
#include "cam_wifi.h"
#include "cam_user_config.h"

// ===========================
// Select camera model in board_config.h
// ===========================
#include "board_config.h"

static camcfg::CameraConfig gCfg;

static bool gCameraReady = false;

void startCameraServer();
void setupLedFlash();

static bool initCamera() {
  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer = LEDC_TIMER_0;
  config.pin_d0 = Y2_GPIO_NUM;
  config.pin_d1 = Y3_GPIO_NUM;
  config.pin_d2 = Y4_GPIO_NUM;
  config.pin_d3 = Y5_GPIO_NUM;
  config.pin_d4 = Y6_GPIO_NUM;
  config.pin_d5 = Y7_GPIO_NUM;
  config.pin_d6 = Y8_GPIO_NUM;
  config.pin_d7 = Y9_GPIO_NUM;
  config.pin_xclk = XCLK_GPIO_NUM;
  config.pin_pclk = PCLK_GPIO_NUM;
  config.pin_vsync = VSYNC_GPIO_NUM;
  config.pin_href = HREF_GPIO_NUM;
  config.pin_sccb_sda = SIOD_GPIO_NUM;
  config.pin_sccb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn = PWDN_GPIO_NUM;
  config.pin_reset = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.frame_size = FRAMESIZE_UXGA;
  config.pixel_format = PIXFORMAT_JPEG;
  config.grab_mode = CAMERA_GRAB_WHEN_EMPTY;
  config.fb_location = CAMERA_FB_IN_PSRAM;
  config.jpeg_quality = 12;
  config.fb_count = 1;

  if (config.pixel_format == PIXFORMAT_JPEG) {
    if (psramFound()) {
      config.jpeg_quality = 10;
      config.fb_count = 2;
      config.grab_mode = CAMERA_GRAB_LATEST;
    } else {
      config.frame_size = FRAMESIZE_SVGA;
      config.fb_location = CAMERA_FB_IN_DRAM;
    }
  } else {
    config.frame_size = FRAMESIZE_240X240;
#if CONFIG_IDF_TARGET_ESP32S3
    config.fb_count = 2;
#endif
  }

#if defined(CAMERA_MODEL_ESP_EYE)
  pinMode(13, INPUT_PULLUP);
  pinMode(14, INPUT_PULLUP);
#endif

  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("Camera init failed with error 0x%x\n", err);
    return false;
  }

  sensor_t *s = esp_camera_sensor_get();
  if (s && s->id.PID == OV3660_PID) {
    s->set_vflip(s, 1);
    s->set_brightness(s, 1);
    s->set_saturation(s, -2);
  }
  if (config.pixel_format == PIXFORMAT_JPEG && s) {
    s->set_framesize(s, FRAMESIZE_QVGA);
  }

#if defined(CAMERA_MODEL_M5STACK_WIDE) || defined(CAMERA_MODEL_M5STACK_ESP32CAM)
  if (s) {
    s->set_vflip(s, 1);
    s->set_hmirror(s, 1);
  }
#endif

#if defined(CAMERA_MODEL_ESP32S3_EYE)
  if (s) s->set_vflip(s, 1);
#endif

#if defined(LED_GPIO_NUM)
  setupLedFlash();
#endif

  return true;
}

void setup() {
  Serial.begin(115200);
  Serial.setDebugOutput(true);
  Serial.println();

  camcfg::begin();
  camcfg::seedFromUserConfigIfEmpty();

  WiFi.setSleep(false);

  const bool hasConfig = camcfg::load(gCfg);
  if (!hasConfig) {
    Serial.println("[CFG] Missing config in NVS.");
    Serial.println("[CFG] Edit cam_user_config.h (SSID/PASS/CONNECT_CODE/SERVER_BASE_URL) and re-flash.");
    while (true) {
      delay(1000);
    }
  }

  gCfg.ssid.trim();
  gCfg.pass.trim();
  gCfg.cameraName.trim();
  gCfg.connectCode.trim();
  gCfg.serverBaseUrl.trim();

  Serial.print("[CFG] SSID=");
  Serial.println(gCfg.ssid);
  Serial.print("[CFG] CameraName=");
  Serial.println(gCfg.cameraName);
  Serial.print("[CFG] ConnectCode=");
  Serial.println(gCfg.connectCode);
  Serial.print("[CFG] ServerBaseUrl=");
  Serial.println(gCfg.serverBaseUrl);

  if (!camwifi::connectWifiWithTimeout(gCfg, CAM_WIFI_CONNECT_TIMEOUT_MS)) {
    Serial.println("[WIFI] Connect failed. Rebooting in 5s...");
    delay(5000);
    ESP.restart();
  }

  Serial.print("[WIFI] Connected. IP=");
  Serial.println(WiFi.localIP());

  // Init camera only after WiFi is connected to avoid brownout during AP provisioning.
  gCameraReady = initCamera();
  if (!gCameraReady) {
    Serial.println("[CAM] init failed; restarting in 2s");
    delay(2000);
    ESP.restart();
  }
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    camwifi::connectWifiWithTimeout(gCfg, CAM_WIFI_CONNECT_TIMEOUT_MS);
    delay(250);
    return;
  }

  const String clipUrl = camcfg::buildClipUrl(gCfg);
  if (clipUrl.length() == 0) {
    Serial.println("[CFG] Missing connectCode/serverBaseUrl in NVS.");
    Serial.println("[CFG] Edit cam_user_config.h and re-flash.");
    delay(2000);
    return;
  }

  if (!gCameraReady) {
    gCameraReady = initCamera();
    if (!gCameraReady) {
      delay(1000);
      return;
    }
  }

  camcfg::CameraConfig uploadCfg = gCfg;
  uploadCfg.serverBaseUrl = gCfg.serverBaseUrl;
  uploadCfg.connectCode = gCfg.connectCode;

  camupload::UploadResult r = camupload::uploadClipOnce(uploadCfg, CAM_CLIP_MAX_MS, CAM_FRAME_INTERVAL_MS);
  if (r == camupload::UploadResult::InvalidUrl) {
    Serial.println("[UPLOAD] Invalid URL (check serverBaseUrl/connectCode)");
    delay(2000);
  }
}
