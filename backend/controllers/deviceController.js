import mongoose from "mongoose";
import Device from "../models/Device.js";
import DeviceStatus from "../models/DeviceStatus.js";
import { publishDeviceCommand } from "../mqtt/commandPublisher.js";

const OFFLINE_AFTER_MS = (Number(process.env.DEVICE_OFFLINE_AFTER_SEC) || 15) * 1000;

function normalizeStatus(status) {
  if (!status) return {};
  if (status instanceof Map) return Object.fromEntries(status.entries());
  if (typeof status === "object") return status;
  return {};
}

function serializeDevice(device) {
  const lastSeenAt = device.lastSeenAt ? new Date(device.lastSeenAt) : null;
  const isStale = !lastSeenAt || Date.now() - lastSeenAt.getTime() > OFFLINE_AFTER_MS;
  const state = device.isBanned ? "banned" : device.isOnline && !isStale ? "online" : "offline";

  return {
    id: String(device._id),
    name: device.name,
    state,
    isOnline: state === "online",
    lastSeenAt: lastSeenAt || null,
    roomId: device.roomId ? String(device.roomId) : null,
    sensors: Array.isArray(device.sensors) ? device.sensors : [],
    controls: Array.isArray(device.controls) ? device.controls : [],
    currentStatus: normalizeStatus(device.currentStatus),
  };
}

export async function listMyDevices(req, res) {
  try {
    const userId = req.userId;

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ ok: false, error: "INVALID_USER" });
    }

    const devices = await Device.find({ ownerId: userId }).sort({ createdAt: -1 }).lean();

    const roomIds = Array.from(
      new Set(
        devices
          .map((d) => (d.roomId ? String(d.roomId) : null))
          .filter(Boolean)
      )
    );

    let roomNameById = {};
    if (roomIds.length > 0) {
      const { default: Room } = await import("../models/Room.js");
      const rooms = await Room.find({ _id: { $in: roomIds }, ownerId: userId })
        .select({ name: 1 })
        .lean();
      roomNameById = Object.fromEntries(rooms.map((r) => [String(r._id), r.name]));
    }

    return res.status(200).json({
      ok: true,
      devices: devices.map((d) => ({
        ...serializeDevice(d),
        roomName: d.roomId ? roomNameById[String(d.roomId)] || null : null,
      })),
    });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function connectDeviceByCode(req, res) {
  try {
    const userId = req.userId;
    const { connectCode } = req.body || {};

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ ok: false, error: "INVALID_USER" });
    }

    if (typeof connectCode !== "string" || connectCode.trim().length === 0) {
      return res.status(400).json({ ok: false, error: "INVALID_CODE" });
    }

    const code = connectCode.trim();

    // Find an existing device with that code.
    let device = await Device.findOne({ connectCode: code });

    if (device) {
      if (device.isBanned) {
        return res.status(403).json({ ok: false, error: "DEVICE_BANNED" });
      }
      if (device.ownerId && String(device.ownerId) !== String(userId)) {
        return res.status(409).json({ ok: false, error: "DEVICE_OWNED" });
      }

      device.ownerId = userId;
      if (!device.name) device.name = "Device-Sensor";
      await device.save();

      return res.status(200).json({ ok: true, device: serializeDevice(device) });
    }

    // If device hasn't reported telemetry yet, create a placeholder.
    device = await Device.create({
      ownerId: userId,
      name: "Device-Sensor",
      connectCode: code,
      isOnline: false,
    });

    return res.status(201).json({ ok: true, device: serializeDevice(device) });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function unlinkMyDevice(req, res) {
  try {
    const userId = req.userId;
    const { id } = req.params;

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ ok: false, error: "INVALID_USER" });
    }

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ ok: false, error: "INVALID_DEVICE" });
    }

    const device = await Device.findOne({ _id: id, ownerId: userId });
    if (!device) {
      return res.status(404).json({ ok: false, error: "NOT_FOUND" });
    }

    device.ownerId = undefined;
    device.roomId = undefined;
    await device.save();

    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function setLedControl(req, res) {
  try {
    const userId = req.userId;
    const { id } = req.params;
    const { value } = req.body || {};

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ ok: false, error: "INVALID_USER" });
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ ok: false, error: "INVALID_DEVICE" });
    }

    if (typeof value !== "boolean") {
      return res.status(400).json({ ok: false, error: "INVALID_VALUE" });
    }

    const device = await Device.findOne({ _id: id, ownerId: userId });
    if (!device) {
      return res.status(404).json({ ok: false, error: "NOT_FOUND" });
    }

    if (device.isBanned) {
      return res.status(403).json({ ok: false, error: "DEVICE_BANNED" });
    }

    const lastSeenAt = device.lastSeenAt ? new Date(device.lastSeenAt) : null;
    const isStale = !lastSeenAt || Date.now() - lastSeenAt.getTime() > OFFLINE_AFTER_MS;
    if (!device.isOnline || isStale) {
      return res.status(409).json({ ok: false, error: "DEVICE_OFFLINE" });
    }

    const mqttId = device?.mqtt?.clientId;
    if (typeof mqttId !== "string" || mqttId.trim().length === 0) {
      return res.status(409).json({ ok: false, error: "DEVICE_OFFLINE" });
    }

    // Ensure controls contain LED so app can render it.
    if (Array.isArray(device.controls)) {
      const hasLed = device.controls.some((c) => c?.key === "led");
      if (!hasLed) {
        device.controls.push({ key: "led", label: "LED", dataType: "boolean", isEnabled: true });
      }
    }

    // Publish command to device
    await publishDeviceCommand({
      deviceMqttId: mqttId,
      command: { type: "control", key: "led", value },
    });

    // Persist status snapshot on server side too
    device.currentStatus = new Map(
      Object.entries({
        ...(device.currentStatus instanceof Map ? Object.fromEntries(device.currentStatus.entries()) : device.currentStatus || {}),
        led: value,
      })
    );
    await device.save();

    await DeviceStatus.create({
      deviceId: device._id,
      ts: new Date(),
      status: { led: value },
      source: "server",
    });

    return res.status(200).json({ ok: true, device: serializeDevice(device) });
  } catch (err) {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function setDeviceControl(req, res) {
  try {
    const userId = req.userId;
    const { id, controlKey } = req.params;
    const { value } = req.body || {};

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ ok: false, error: "INVALID_USER" });
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ ok: false, error: "INVALID_DEVICE" });
    }

    const key = typeof controlKey === "string" ? controlKey.trim() : "";
    if (!key) return res.status(400).json({ ok: false, error: "INVALID_CONTROL" });

    if (typeof value !== "boolean") {
      return res.status(400).json({ ok: false, error: "INVALID_VALUE" });
    }

    const device = await Device.findOne({ _id: id, ownerId: userId });
    if (!device) {
      return res.status(404).json({ ok: false, error: "NOT_FOUND" });
    }

    if (device.isBanned) {
      return res.status(403).json({ ok: false, error: "DEVICE_BANNED" });
    }

    const lastSeenAt = device.lastSeenAt ? new Date(device.lastSeenAt) : null;
    const isStale = !lastSeenAt || Date.now() - lastSeenAt.getTime() > OFFLINE_AFTER_MS;
    if (!device.isOnline || isStale) {
      return res.status(409).json({ ok: false, error: "DEVICE_OFFLINE" });
    }

    const mqttId = device?.mqtt?.clientId;
    if (typeof mqttId !== "string" || mqttId.trim().length === 0) {
      return res.status(409).json({ ok: false, error: "DEVICE_OFFLINE" });
    }

    const controls = Array.isArray(device.controls) ? device.controls : [];
    const def = controls.find((c) => c?.key === key);
    if (!def || def.isEnabled === false) {
      return res.status(400).json({ ok: false, error: "CONTROL_NOT_SUPPORTED" });
    }

    await publishDeviceCommand({
      deviceMqttId: mqttId,
      command: { type: "control", key, value },
    });

    device.currentStatus = new Map(
      Object.entries({
        ...(device.currentStatus instanceof Map
          ? Object.fromEntries(device.currentStatus.entries())
          : device.currentStatus || {}),
        [key]: value,
      })
    );
    await device.save();

    await DeviceStatus.create({
      deviceId: device._id,
      ts: new Date(),
      status: { [key]: value },
      source: "server",
    });

    return res.status(200).json({ ok: true, device: serializeDevice(device) });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}
