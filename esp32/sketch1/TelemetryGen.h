#pragma once

#include <Arduino.h>

struct Telemetry {
  float temperature;
  float humidity;
};

class TelemetryGen {
public:
  void begin();
  Telemetry next();
};
