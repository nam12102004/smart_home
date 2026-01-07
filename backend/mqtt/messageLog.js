const MAX_PER_DEVICE = Number(process.env.MQTT_LOG_MAX_PER_DEVICE) || 200;

// deviceMqttId -> [{ dir, topic, payload, ts }]
const logs = new Map();

export function pushMqttLog({ deviceMqttId, dir, topic, payload }) {
  if (!deviceMqttId) return;
  const key = String(deviceMqttId);
  const list = logs.get(key) || [];
  list.push({ dir, topic, payload, ts: new Date().toISOString() });
  while (list.length > MAX_PER_DEVICE) list.shift();
  logs.set(key, list);
}

export function getMqttLog(deviceMqttId) {
  return logs.get(String(deviceMqttId)) || [];
}

export function clearMqttLog(deviceMqttId) {
  logs.delete(String(deviceMqttId));
}
