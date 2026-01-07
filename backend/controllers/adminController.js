import mongoose from "mongoose";
import User from "../models/User.js";
import Device from "../models/Device.js";
import Automation from "../models/Automation.js";
import Schedule from "../models/Schedule.js";
import DeviceStatus from "../models/DeviceStatus.js";
import { getMqttLog } from "../mqtt/messageLog.js";

const OFFLINE_AFTER_MS = (Number(process.env.DEVICE_OFFLINE_AFTER_SEC) || 15) * 1000;

function normalizeStatus(status) {
  if (!status) return {};
  if (status instanceof Map) return Object.fromEntries(status.entries());
  if (typeof status === "object") return status;
  return {};
}

function toNum(val) {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "boolean") return val ? 1 : 0;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function computeDeviceState(d) {
  const lastSeenAt = d?.lastSeenAt ? new Date(d.lastSeenAt) : null;
  const isStale = !lastSeenAt || Date.now() - lastSeenAt.getTime() > OFFLINE_AFTER_MS;
  const state = d?.isBanned ? "banned" : d?.isOnline && !isStale ? "online" : "offline";
  return { state, isOnline: state === "online", lastSeenAt: lastSeenAt || null };
}

export async function listUsers(req, res) {
  try {
    const users = await User.find({ role: { $ne: "admin" } })
      .sort({ createdAt: -1 })
      .select({ email: 1, displayName: 1, isActive: 1, lastLoginAt: 1, createdAt: 1 })
      .lean();

    const ids = users.map((u) => u._id);
    const deviceCounts = await Device.aggregate([
      { $match: { ownerId: { $in: ids } } },
      { $group: { _id: "$ownerId", count: { $sum: 1 } } },
    ]);
    const countByUser = Object.fromEntries(deviceCounts.map((x) => [String(x._id), x.count]));

    return res.status(200).json({
      ok: true,
      users: users.map((u) => ({
        id: String(u._id),
        email: u.email,
        displayName: u.displayName || null,
        isActive: Boolean(u.isActive),
        lastLoginAt: u.lastLoginAt || null,
        createdAt: u.createdAt,
        deviceCount: countByUser[String(u._id)] || 0,
      })),
    });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function getUserDetail(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ ok: false, error: "INVALID_USER" });

    const user = await User.findById(id)
      .select({ email: 1, displayName: 1, isActive: 1, lastLoginAt: 1, createdAt: 1 })
      .lean();
    if (!user) return res.status(404).json({ ok: false, error: "NOT_FOUND" });

    const devices = await Device.find({ ownerId: id })
      .select({ name: 1, isOnline: 1, lastSeenAt: 1, isBanned: 1, roomId: 1, mqtt: 1 })
      .lean();

    return res.status(200).json({
      ok: true,
      user: {
        id: String(user._id),
        email: user.email,
        displayName: user.displayName || null,
        isActive: Boolean(user.isActive),
        lastLoginAt: user.lastLoginAt || null,
        createdAt: user.createdAt,
      },
      devices: devices.map((d) => ({
        ...computeDeviceState(d),
        id: String(d._id),
        name: d.name,
        isBanned: Boolean(d.isBanned),
        roomId: d.roomId ? String(d.roomId) : null,
        deviceMqttId: d?.mqtt?.clientId || null,
      })),
    });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function unlinkUserDevice(req, res) {
  try {
    const { id, deviceId } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ ok: false, error: "INVALID_USER" });
    if (!mongoose.isValidObjectId(deviceId)) return res.status(400).json({ ok: false, error: "INVALID_DEVICE" });

    await Device.updateOne(
      { _id: deviceId, ownerId: id },
      { $unset: { ownerId: 1, roomId: 1 } }
    );

    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function deleteUser(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ ok: false, error: "INVALID_USER" });

    // unlink devices
    await Device.updateMany({ ownerId: id }, { $unset: { ownerId: 1, roomId: 1 } });

    // delete automations and schedules
    await Automation.deleteMany({ ownerId: id });
    await Schedule.deleteMany({ ownerId: id });

    await User.deleteOne({ _id: id, role: { $ne: "admin" } });

    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function listDevices(req, res) {
  try {
    const devices = await Device.find({})
      .sort({ updatedAt: -1 })
      .select({ name: 1, ownerId: 1, isOnline: 1, lastSeenAt: 1, isBanned: 1, mqtt: 1, currentStatus: 1 })
      .lean();

    return res.status(200).json({
      ok: true,
      devices: devices.map((d) => ({
        ...computeDeviceState(d),
        id: String(d._id),
        name: d.name,
        ownerId: d.ownerId ? String(d.ownerId) : null,
        isBanned: Boolean(d.isBanned),
        deviceMqttId: d?.mqtt?.clientId || null,
        currentStatus: normalizeStatus(d.currentStatus),
      })),
    });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function getDeviceDetail(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ ok: false, error: "INVALID_DEVICE" });

    const device = await Device.findById(id).lean();
    if (!device) return res.status(404).json({ ok: false, error: "NOT_FOUND" });

    const deviceMqttId = device?.mqtt?.clientId;

    return res.status(200).json({
      ok: true,
      device: {
        ...computeDeviceState(device),
        id: String(device._id),
        name: device.name,
        ownerId: device.ownerId ? String(device.ownerId) : null,
        isBanned: Boolean(device.isBanned),
        mqtt: device.mqtt || null,
        sensors: device.sensors || [],
        controls: device.controls || [],
        currentStatus: normalizeStatus(device.currentStatus),
      },
      mqttLog: deviceMqttId ? getMqttLog(deviceMqttId) : [],
    });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function setDeviceBanned(req, res) {
  try {
    const { id } = req.params;
    const { banned } = req.body || {};

    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ ok: false, error: "INVALID_DEVICE" });
    if (typeof banned !== "boolean") return res.status(400).json({ ok: false, error: "INVALID_INPUT" });

    await Device.updateOne({ _id: id }, { $set: { isBanned: banned } });

    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function getDeviceSensorsSeries(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ ok: false, error: "INVALID_DEVICE" });
    }

    const device = await Device.findById(id).select({ _id: 1 });
    if (!device) return res.status(404).json({ ok: false, error: "NOT_FOUND" });

    const minutes = Math.min(60, Math.max(1, Number(req.query?.minutes) || 10));
    const intervalSec = Math.min(10, Math.max(1, Number(req.query?.intervalSec) || 1));

    const intervalMs = intervalSec * 1000;
    const nowMs = Date.now();
    const startMs = nowMs - minutes * 60 * 1000;

    const docs = await DeviceStatus.find({ deviceId: id, ts: { $gte: new Date(startMs) } })
      .sort({ ts: 1 })
      .lean();

    const points = Math.floor((nowMs - startMs) / intervalMs) + 1;
    const ts = Array.from({ length: points }, (_, i) => new Date(startMs + i * intervalMs).toISOString());

    const series = {};

    for (const doc of docs) {
      const t = new Date(doc.ts).getTime();
      const idx = Math.floor((t - startMs) / intervalMs);
      if (idx < 0 || idx >= points) continue;

      const status = normalizeStatus(doc.status);
      for (const [key, rawVal] of Object.entries(status)) {
        const num = toNum(rawVal);
        if (num == null) continue;
        if (!series[key]) series[key] = Array(points).fill(0);
        series[key][idx] = num;
      }
    }

    return res.status(200).json({
      ok: true,
      minutes,
      intervalSec,
      start: new Date(startMs).toISOString(),
      ts,
      series,
    });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function listUserAutomations(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ ok: false, error: "INVALID_USER" });

    const items = await Automation.find({ ownerId: id })
      .sort({ priority: -1, createdAt: -1 })
      .select({ name: 1, enabled: 1, priority: 1, createdAt: 1 })
      .lean();

    return res.status(200).json({
      ok: true,
      items: items.map((a) => ({
        id: String(a._id),
        name: a.name,
        enabled: Boolean(a.enabled),
        priority: a.priority ?? 0,
        createdAt: a.createdAt,
      })),
    });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function deleteUserAutomation(req, res) {
  try {
    const { id, automationId } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ ok: false, error: "INVALID_USER" });
    if (!mongoose.isValidObjectId(automationId)) return res.status(400).json({ ok: false, error: "INVALID_ID" });

    await Automation.deleteOne({ _id: automationId, ownerId: id });
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function listUserSchedules(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ ok: false, error: "INVALID_USER" });

    const items = await Schedule.find({ ownerId: id })
      .sort({ priority: -1, createdAt: -1 })
      .select({ name: 1, enabled: 1, priority: 1, type: 1, nextRunAt: 1, createdAt: 1 })
      .lean();

    return res.status(200).json({
      ok: true,
      items: items.map((s) => ({
        id: String(s._id),
        name: s.name,
        enabled: Boolean(s.enabled),
        priority: s.priority ?? 0,
        type: s.type,
        nextRunAt: s.nextRunAt || null,
        createdAt: s.createdAt,
      })),
    });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function deleteUserSchedule(req, res) {
  try {
    const { id, scheduleId } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ ok: false, error: "INVALID_USER" });
    if (!mongoose.isValidObjectId(scheduleId)) return res.status(400).json({ ok: false, error: "INVALID_ID" });

    await Schedule.deleteOne({ _id: scheduleId, ownerId: id });
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}
