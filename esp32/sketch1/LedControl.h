#pragma once

#include <Arduino.h>


void ledControlBegin(uint8_t gpio = 2);
void ledSet(bool on);
bool ledIsOn();
