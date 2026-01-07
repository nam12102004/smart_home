import mqtt from "mqtt";
import { pushMqttLog } from "./messageLog.js";

function getConfig() {
  const host = process.env.MQTT_HOST || "broker.hivemq.com";
  const port = Number(process.env.MQTT_PORT) || 1883;
  const base = process.env.MQTT_BASE_TOPIC || "projectIII/esp32";
  return { host, port, base };
}

let cachedClient;

export function getMqttClient() {
  if (cachedClient) return cachedClient;

  const { host, port } = getConfig();
  const url = `mqtt://${host}:${port}`;

  cachedClient = mqtt.connect(url, {
    clientId: `backend-cmd-${Date.now()}`,
    reconnectPeriod: 1000,
  });

  cachedClient.on("connect", () => {
    console.log(`[MQTT-CMD] Connected: ${url}`);
  });

  cachedClient.on("reconnect", () => {
    console.log("[MQTT-CMD] Reconnecting...");
  });

  cachedClient.on("error", (err) => {
    console.error("[MQTT-CMD] Error:", err?.message || err);
  });

  return cachedClient;
}

export async function publishDeviceCommand({ deviceMqttId, command }) {
  const { base } = getConfig();
  const topic = `${base}/${deviceMqttId}/command`;

  const client = getMqttClient();

  const payload = JSON.stringify({
    ts: new Date().toISOString(),
    ...command,
  });

  return new Promise((resolve, reject) => {
    client.publish(topic, payload, { qos: 0 }, (err) => {
      if (err) return reject(err);
      console.log(`[MQTT-CMD] ${topic} -> ${payload}`);
      pushMqttLog({ deviceMqttId, dir: "out", topic, payload });
      resolve();
    });
  });
}
