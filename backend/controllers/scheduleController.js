import mongoose from "mongoose";
import Schedule from "../models/Schedule.js";
import Device from "../models/Device.js";

function serializeSchedule(s) {
  return {
    id: String(s._id),
    name: s.name,
    enabled: Boolean(s.enabled),
    priority: Number(s.priority ?? 0),
    type: s.type || "daily",
    timezone: s.timezone || "Asia/Ho_Chi_Minh",
    runAt: s.runAt || null,
    timeOfDay: s.timeOfDay || null,
    daysOfWeek: Array.isArray(s.daysOfWeek) ? s.daysOfWeek : [],
    nextRunAt: s.nextRunAt || null,
    lastRunAt: s.lastRunAt || null,
    lastResult: s.lastResult || null,
    steps: Array.isArray(s.steps)
      ? s.steps.map((st) => ({
          deviceId: String(st.deviceId),
          controlKey: st.controlKey,
          value: st.value,
          stopValue: st.stopValue,
          delayMs: Number(st.delayMs ?? 0),
          durationMs: Number(st.durationMs ?? 0),
        }))
      : [],
  };
}

function asObjectId(value) {
  if (!value) return null;
  const s = String(value);
  return mongoose.Types.ObjectId.isValid(s) ? new mongoose.Types.ObjectId(s) : null;
}

function normalizeStep(raw) {
  const deviceId = asObjectId(raw?.deviceId);
  const controlKey = typeof raw?.controlKey === "string" ? raw.controlKey.trim() : "";
  const value = raw?.value;
  if (!deviceId || !controlKey || value === undefined) return null;

  const delayMs = Number(raw?.delayMs ?? 0);
  const durationMs = Number(raw?.durationMs ?? 0);

  return {
    deviceId,
    controlKey,
    value,
    stopValue: raw?.stopValue,
    delayMs: Number.isFinite(delayMs) && delayMs >= 0 ? delayMs : 0,
    durationMs: Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : 0,
  };
}

function normalizePriority(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 1;
  const int = Math.trunc(n);
  if (int < 1 || int > 3) return null;
  return int;
}

function assertNoOverlappingSteps(steps) {
  const byResource = new Map();

  for (const s of steps) {
    const rk = `${String(s.deviceId)}:${String(s.controlKey)}`;
    const start = Math.max(0, Number(s.delayMs ?? 0) || 0);
    const duration = Math.max(0, Number(s.durationMs ?? 0) || 0);
    const end = duration > 0 ? start + duration : Number.POSITIVE_INFINITY;

    if (!byResource.has(rk)) byResource.set(rk, []);
    byResource.get(rk).push({ start, end });
  }

  for (const [rk, intervals] of byResource.entries()) {
    intervals.sort((a, b) => a.start - b.start || a.end - b.end);

    for (let i = 1; i < intervals.length; i++) {
      const prev = intervals[i - 1];
      const cur = intervals[i];

      if (cur.start === prev.start) {
        const err = new Error(`Duplicate action time for ${rk} at delayMs=${cur.start}`);
        err.status = 400;
        throw err;
      }

      if (cur.start < prev.end) {
        const err = new Error(`Overlapping actions for ${rk} (delayMs ${prev.start}..${prev.end} overlaps ${cur.start}..${cur.end})`);
        err.status = 400;
        throw err;
      }
    }
  }
}

async function assertDevicesOwnedByUser({ userId, deviceIds }) {
  const unique = Array.from(new Set(deviceIds.map(String)));
  if (unique.length === 0) return;

  const owned = await Device.find({ _id: { $in: unique }, ownerId: userId }).select({ _id: 1 });
  const ownedSet = new Set(owned.map((d) => String(d._id)));

  for (const id of unique) {
    if (!ownedSet.has(String(id))) {
      const err = new Error(`Device not owned: ${id}`);
      err.status = 403;
      throw err;
    }
  }
}

function computeNextRunAtFromRunAt(runAt) {
  if (!runAt) return null;
  const d = new Date(runAt);
  return Number.isFinite(d.getTime()) ? d : null;
}

export async function listMySchedules(req, res) {
  const ownerId = req.userId;
  const items = await Schedule.find({ ownerId }).sort({ priority: -1, nextRunAt: 1, createdAt: -1 });
  res.status(200).json({ ok: true, items: items.map(serializeSchedule) });
}

export async function createSchedule(req, res) {
  const ownerId = req.userId;
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name) return res.status(400).json({ ok: false, message: "name is required" });

  const enabled = req.body?.enabled !== false;
  const priority = normalizePriority(req.body?.priority);
  if (priority == null) return res.status(400).json({ ok: false, message: "priority must be 1..3" });

  // New rule: schedule is a single timepoint.
  const type = "oneShot";
  const runAt = req.body?.runAt ? new Date(req.body.runAt) : null;

  const stepsRaw = Array.isArray(req.body?.steps) ? req.body.steps : [];
  const steps = stepsRaw.map(normalizeStep).filter(Boolean);
  if (steps.length === 0) return res.status(400).json({ ok: false, message: "steps must have at least 1 step" });

  try {
    assertNoOverlappingSteps(steps);
  } catch (e) {
    return res.status(e.status || 400).json({ ok: false, message: e.message || "invalid steps" });
  }

  await assertDevicesOwnedByUser({ userId: ownerId, deviceIds: steps.map((s) => s.deviceId) });

  const nextRunAt = computeNextRunAtFromRunAt(runAt);
  if (!nextRunAt) return res.status(400).json({ ok: false, message: "runAt is required and must be a valid datetime" });

  const item = await Schedule.create({
    ownerId,
    name,
    enabled,
    priority,
    type,
    runAt,
    steps,
    nextRunAt,
  });

  res.status(201).json({ ok: true, item: serializeSchedule(item) });
}

export async function updateSchedule(req, res) {
  const ownerId = req.userId;
  const id = req.params?.id;
  if (!mongoose.Types.ObjectId.isValid(String(id))) {
    return res.status(400).json({ ok: false, message: "invalid id" });
  }

  const existing = await Schedule.findOne({ _id: id, ownerId });
  if (!existing) return res.status(404).json({ ok: false, message: "not found" });

  const patch = {};
  if (typeof req.body?.name === "string") patch.name = req.body.name.trim();
  if (typeof req.body?.enabled === "boolean") patch.enabled = req.body.enabled;
  if (req.body?.priority != null) {
    const priority = normalizePriority(req.body.priority);
    if (priority == null) return res.status(400).json({ ok: false, message: "priority must be 1..3" });
    patch.priority = priority;
  }

  // New rule: schedule is a single timepoint.
  patch.type = "oneShot";
  if (req.body?.runAt != null) patch.runAt = req.body.runAt ? new Date(req.body.runAt) : null;

  if (req.body?.steps != null) {
    const stepsRaw = Array.isArray(req.body.steps) ? req.body.steps : [];
    const steps = stepsRaw.map(normalizeStep).filter(Boolean);
    if (steps.length === 0) return res.status(400).json({ ok: false, message: "steps must have at least 1" });

    try {
      assertNoOverlappingSteps(steps);
    } catch (e) {
      return res.status(e.status || 400).json({ ok: false, message: e.message || "invalid steps" });
    }

    patch.steps = steps;
  }

  const mergedRunAt = patch.runAt ?? existing.runAt;
  const nextRunAt = computeNextRunAtFromRunAt(mergedRunAt);
  if (!nextRunAt) return res.status(400).json({ ok: false, message: "runAt is required and must be a valid datetime" });
  patch.nextRunAt = nextRunAt;

  if (patch.steps) {
    await assertDevicesOwnedByUser({ userId: ownerId, deviceIds: patch.steps.map((s) => s.deviceId) });
  }

  const item = await Schedule.findOneAndUpdate({ _id: id, ownerId }, { $set: patch }, { new: true });
  res.status(200).json({ ok: true, item: serializeSchedule(item) });
}

export async function deleteSchedule(req, res) {
  const ownerId = req.userId;
  const id = req.params?.id;
  await Schedule.deleteOne({ _id: id, ownerId });
  res.status(200).json({ ok: true });
}
