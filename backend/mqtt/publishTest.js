import mqtt from "mqtt";

const host = process.env.MQTT_HOST || "broker.hivemq.com";
const port = Number(process.env.MQTT_PORT) || 1883;
const baseTopic = process.env.MQTT_BASE_TOPIC || "projectIII/esp32";

const deviceId = process.env.DEVICE_ID || "test-device";
const deviceName = process.env.DEVICE_NAME || "Device-Sensor";
const connectCode = process.env.CONNECT_CODE || "123";
const topic = `${baseTopic}/${deviceId}/telemetry`;

const url = `mqtt://${host}:${port}`;
const client = mqtt.connect(url, {
  clientId: `publisher-${Date.now()}`,
});

function rand(min, max) {
  return Math.round((min + Math.random() * (max - min)) * 100) / 100;
}

client.on("connect", () => {
  console.log(`[PUB] Connected: ${url}`);
  console.log(`[PUB] Publishing to: ${topic} (every 1s)`);

  setInterval(() => {
    const payload = {
      deviceId,
      deviceName,
      connectCode,
      temperature: rand(20, 35),
      humidity: rand(40, 80),
    };

    const text = JSON.stringify(payload);
    client.publish(topic, text);
    console.log(`[PUB] ${topic} -> ${text}`);
  }, 1000);
});

client.on("error", (err) => {
  console.error("[PUB] Error:", err?.message || err);
});
