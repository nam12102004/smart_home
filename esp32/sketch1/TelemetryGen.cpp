#include "TelemetryGen.h"

void TelemetryGen::begin() {
  randomSeed((uint32_t)esp_random());
}

Telemetry TelemetryGen::next() {
  
  int t100 = random(2000, 3500);
  int h100 = random(4000, 8000);

  Telemetry out;
  out.temperature = t100 / 100.0f;
  out.humidity = h100 / 100.0f;
  return out;
}
