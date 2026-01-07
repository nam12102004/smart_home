#pragma once

#include <Arduino.h>

// Provisioning + streaming constants
static constexpr const char *CAM_PREF_NS = "camcfg";

static constexpr uint32_t CAM_WIFI_CONNECT_TIMEOUT_MS = 15000;
static constexpr uint32_t CAM_FRAME_INTERVAL_MS = 200;
static constexpr uint32_t CAM_CLIP_MAX_MS = 20UL * 60UL * 1000UL;

static constexpr const char *CAM_MJPEG_BOUNDARY = "projectIIIcam";
