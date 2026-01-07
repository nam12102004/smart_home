import mqtt from "mqtt";
import mongoose from "mongoose";
import Device from "../models/Device.js";
import SensorData from "../models/SensorData.js";
import DeviceStatus from "../models/DeviceStatus.js";
import { automationEngine } from "../automation/runtime.js";
import { pushMqttLog } from "./messageLog.js";

function asNumber(value) {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

const RESERVED_PAYLOAD_KEYS = new Set(["deviceId", "deviceName", "connectCode", "led"]);

function coercePrimitive(value) {
  if (value == null) return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return asNumber(value);
  if (typeof value === "string") {
    const text = value.trim();
    if (text.length === 0) return null;
    // Avoid unbounded payload sizes.
    return text.length > 256 ? text.slice(0, 256) : text;
  }
  // Ignore arrays/objects for now.
  return null;
}

function inferUnitForKey(key) {
  if (key === "temperature") return "°C";
  if (key === "humidity") return "%";
  if (key === "lightPercent") return "%";
  if (key === "mq2Adc" || key === "lightAdc") return "adc";
  return undefined;
}

const CONTROL_STATUS_KEYS = new Set(["led", "led2", "servo", "buzzer"]);

async function getOrCreateDeviceByClientId(clientId, telemetryTopic) {
  const update = {
    $setOnInsert: {
      name: `Device-Sensor`,
    },
    $set: {
      lastSeenAt: new Date(),
      isOnline: true,
      "mqtt.clientId": clientId,
      "mqtt.telemetryTopic": telemetryTopic,
    },
  };

  return await Device.findOneAndUpdate({ "mqtt.clientId": clientId }, update, {
    upsert: true,
    new: true,
  });
}

async function getOrCreateDevice({ clientId, telemetryTopic, connectCode }) {
  // If the device is already pre-registered by connectCode, bind telemetry to that same record.
  if (connectCode) {
    const update = {
      $setOnInsert: {
        name: `Device-Sensor`,
        connectCode,
      },
      $set: {
        lastSeenAt: new Date(),
        isOnline: true,
        "mqtt.clientId": clientId,
        "mqtt.telemetryTopic": telemetryTopic,
      },
    };

    return await Device.findOneAndUpdate({ connectCode }, update, {
      upsert: true,
      new: true,
    });
  }

  return await getOrCreateDeviceByClientId(clientId, telemetryTopic);
}

async function persistTelemetry({ clientId, topic, payload }) {
  const led = typeof payload?.led === "boolean" ? payload.led : null;

  const deviceName =
    typeof payload?.deviceName === "string" && payload.deviceName.trim().length > 0
      ? payload.deviceName.trim()
      : "Device-Sensor";

  const connectCode =
    payload?.connectCode != null && String(payload.connectCode).trim().length > 0
      ? String(payload.connectCode).trim()
      : undefined;

  const values = {};
  if (payload && typeof payload === "object") {
    for (const [key, raw] of Object.entries(payload)) {
      if (RESERVED_PAYLOAD_KEYS.has(key)) continue;
      const coerced = coercePrimitive(raw);
      if (coerced == null) continue;
      values[key] = coerced;
    }
  }

  const statusValues = {};
  if (led != null) statusValues.led = led;

  // Promote selected boolean keys to controls so the mobile UI can toggle them.
  for (const [key, v] of Object.entries(values)) {
    if (!CONTROL_STATUS_KEYS.has(key)) continue;
    if (typeof v !== "boolean") continue;
    statusValues[key] = v;
  }

  const meta = {
    mqttTopic: topic,
  };

  const device = await getOrCreateDevice({
    clientId,
    telemetryTopic: topic,
    connectCode,
  });

  if (device?.isBanned) {
    console.log(`[MQTT] Ignored telemetry for banned device=${String(device._id)} clientId=${clientId}`);
    return;
  }

  // Keep Device identity fields in sync (safe defaults)
  device.name = deviceName;
  if (!device.connectCode && connectCode) device.connectCode = connectCode;

  // Ensure device.sensors reflects any incoming keys so the mobile UI can render dynamically.
  if (device && values && typeof values === "object") {
    const existingKeys = new Set(
      Array.isArray(device.sensors) ? device.sensors.map((s) => s?.key).filter(Boolean) : []
    );

    for (const key of Object.keys(values)) {
      if (existingKeys.has(key)) continue;

      const unit = inferUnitForKey(key);
      const value = values[key];
      const dataType = typeof value === "boolean" ? "boolean" : typeof value === "string" ? "string" : "number";

      device.sensors.push({
        key,
        label: key,
        unit,
        dataType,
        isEnabled: true,
      });
      existingKeys.add(key);
    }
  }

  // Ensure device.controls reflects controllable/status keys (demo: led)
  if (device && statusValues && typeof statusValues === "object") {
    const existingKeys = new Set(
      Array.isArray(device.controls) ? device.controls.map((c) => c?.key).filter(Boolean) : []
    );

    for (const key of Object.keys(statusValues)) {
      if (existingKeys.has(key)) continue;
      device.controls.push({
        key,
        label: key.toUpperCase(),
        dataType: "boolean",
        isEnabled: true,
      });
      existingKeys.add(key);
    }
  }

  if (Object.keys(values).length > 0) {
    await SensorData.create({
      deviceId: device._id,
      ts: new Date(),
      values,
      meta,
    });

    console.log(
      `[DB] SensorData saved: device=${String(device._id)} clientId=${clientId} values=${JSON.stringify(values)}`
    );
  }

  // Keep a "latest" status snapshot too (optional, but useful)
  await DeviceStatus.create({
    deviceId: device._id,
    ts: new Date(),
    status: {
      ...values,
      ...statusValues,
    },
    source: "device",
  });

  console.log(
    `[DB] DeviceStatus saved: device=${String(device._id)} clientId=${clientId}`
  );

  // Also reflect in Device currentStatus
  device.currentStatus = new Map(Object.entries({ ...values, ...statusValues }));
  device.lastSeenAt = new Date();
  device.isOnline = true;
  await device.save();

  try {
    await automationEngine.onDeviceStatusUpdated({
      deviceId: device._id,
      status: device.currentStatus,
    });
  } catch (err) {
    console.error("[AUTO] Evaluate error:", err?.message || err);
  }
}

export function startTelemetrySubscriber() {
  const host = process.env.MQTT_HOST || "broker.hivemq.com";
  const port = Number(process.env.MQTT_PORT) || 1883;
  const topic = process.env.MQTT_SUB_TOPIC || "projectIII/esp32/+/telemetry";

  const url = `mqtt://${host}:${port}`;
  const client = mqtt.connect(url, {
    clientId: `backend-sub-${Date.now()}`,
    reconnectPeriod: 1000,
  });

  client.on("connect", () => {
    console.log(`[MQTT] Connected: ${url}`);
    client.subscribe(topic, { qos: 0 }, (err) => {
      if (err) {
        console.error("[MQTT] Subscribe error:", err?.message || err);
      } else {
        console.log(`[MQTT] Subscribed: ${topic}`);
      }
    });
  });

  client.on("reconnect", () => {
    console.log("[MQTT] Reconnecting...");
  });

  client.on("error", (err) => {
    console.error("[MQTT] Error:", err?.message || err);
  });

  client.on("message", async (msgTopic, buf) => {
    const text = buf?.toString("utf8") || "";
    console.log(`[MQTT] ${msgTopic} -> ${text}`);

    // Best-effort: capture for admin debug view
    const deviceMqttId = String(msgTopic).split("/")[2] || "unknown";
    pushMqttLog({ deviceMqttId, dir: "in", topic: msgTopic, payload: text });

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return;
    }

    // Expect deviceId as a string (ESP32 chip id). Fallback: parse from topic.
    const clientId =
      typeof parsed?.deviceId === "string" && parsed.deviceId.length > 0
        ? parsed.deviceId
        : String(msgTopic).split("/")[2] || "unknown";

    try {
      await persistTelemetry({ clientId, topic: msgTopic, payload: parsed });
    } catch (err) {
      console.error("[MQTT] Persist error:", err?.message || err);
    }
  });

  return client;
}

export function startTelemetrySubscriberWhenDbReady() {
  if (mongoose.connection?.readyState === 1) {
    startTelemetrySubscriber();
    return;
  }

  mongoose.connection.once("connected", () => {
    startTelemetrySubscriber();
  });
}
