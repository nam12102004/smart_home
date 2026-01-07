ESP32 WiFi Provisioning + MQTT Telemetry (HiveMQ public)

- AP SSID: ESP32-SETUP
- AP password: 12345678

Flow:
1) ESP32 boots
2) If no saved WiFi or connect fails -> start AP + captive portal at http://192.168.4.1
3) Enter WiFi credentials -> ESP32 connects STA
4) Publish random telemetry every 1s to broker.hivemq.com:1883

Topic:
- projectIII/esp32/<deviceId>/telemetry

Payload JSON:
{"deviceId":"<deviceId>","temperature":25.12,"humidity":55.34}
