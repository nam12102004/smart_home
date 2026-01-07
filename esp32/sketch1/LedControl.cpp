#include "LedControl.h"

namespace {
uint8_t ledGpio = 2;
bool ledOn = false;
}

void ledControlBegin(uint8_t gpio) {
  ledGpio = gpio;
  pinMode(ledGpio, OUTPUT);
  ledSet(false);
}

void ledSet(bool on) {
  ledOn = on;
  digitalWrite(ledGpio, ledOn ? HIGH : LOW);

  Serial.print("[LED] GPIO");
  Serial.print(ledGpio);
  Serial.print(" = ");
  Serial.println(ledOn ? "ON" : "OFF");
}

bool ledIsOn() {
  return ledOn;
}
