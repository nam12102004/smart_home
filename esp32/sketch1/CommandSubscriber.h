#pragma once

#include <Arduino.h>

class MqttTelemetry;

void commandSubscriberBegin(MqttTelemetry* mqtt);
void commandSubscriberLoop();
