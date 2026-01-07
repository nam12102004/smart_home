import mongoose from "mongoose";
import Automation from "../models/Automation.js";
import Device from "../models/Device.js";

function serializeAutomation(a) {
  return {
    id: String(a._id),
    name: a.name,
    enabled: Boolean(a.enabled),
    priority: Number(a.priority ?? 0),
    repeatMode: a.repeatMode || "while_true",
    lastTriggeredAt: a.lastTriggeredAt || null,
    conditions: Array.isArray(a.conditions)
      ? a.conditions.map((c) => ({
          deviceId: String(c.deviceId),
          sensorKey: c.sensorKey,
          op: c.op,
          value: c.value,
        }))
      : [],
    steps: Array.isArray(a.steps)
      ? a.steps.map((s) => {
          const kind = typeof s.kind === "string" && s.kind ? s.kind : "control";
          if (kind === "notify") {
            return {
              kind: "notify",
              title: s.title || "",
              body: s.body || "",
              delayMs: Number(s.delayMs ?? 0),
            };
          }

          return {
            kind: "control",
            deviceId: String(s.deviceId),
            controlKey: s.controlKey,
            value: s.value,
            stopValue: s.stopValue,
            delayMs: Number(s.delayMs ?? 0),
            durationMs: Number(s.durationMs ?? 0),
          };
        })
      : [],
  };
}

function asObjectId(value) {
  if (!value) return null;
  const s = String(value);
  return mongoose.Types.ObjectId.isValid(s) ? new mongoose.Types.ObjectId(s) : null;
}

function normalizeOp(op) {
  const allowed = new Set([">", ">=", "<", "<=", "==", "!="]);
  return allowed.has(op) ? op : null;
}

function normalizeCondition(raw) {
  const deviceId = asObjectId(raw?.deviceId);
  const sensorKey = typeof raw?.sensorKey === "string" ? raw.sensorKey.trim() : "";
  const op = normalizeOp(raw?.op);
  const value = raw?.value;
  if (!deviceId || !sensorKey || !op || value === undefined) return null;
  return { deviceId, sensorKey, op, value };
}

function normalizeStep(raw) {
  const kindRaw = typeof raw?.kind === "string" ? raw.kind.trim() : "";
  const kind = kindRaw === "notify" ? "notify" : "control";

  const delayMs = Number(raw?.delayMs ?? 0);
  const delayMsNorm = Number.isFinite(delayMs) && delayMs >= 0 ? delayMs : 0;

  if (kind === "notify") {
    const title = typeof raw?.title === "string" ? raw.title.trim() : "";
    const body = typeof raw?.body === "string" ? raw.body.trim() : "";
    if (!title && !body) return null;
    return { kind: "notify", title, body, delayMs: delayMsNorm, durationMs: 0 };
  }

  const deviceId = asObjectId(raw?.deviceId);
  const controlKey = typeof raw?.controlKey === "string" ? raw.controlKey.trim() : "";
  const value = raw?.value;
  if (!deviceId || !controlKey || value === undefined) return null;

  const durationMs = Number(raw?.durationMs ?? 0);

  return {
    kind: "control",
    deviceId,
    controlKey,
    value,
    stopValue: raw?.stopValue,
    delayMs: delayMsNorm,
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
    if ((s?.kind || "control") !== "control") continue;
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

      // Reject same start time ("duplicate time")
      if (cur.start === prev.start) {
        const err = new Error(`Duplicate action time for ${rk} at delayMs=${cur.start}`);
        err.status = 400;
        throw err;
      }

      // Reject overlap for same device function
      if (cur.start < prev.end) {
        const err = new Error(`Overlapping actions for ${rk} (delayMs ${prev.start}..${prev.end} overlaps ${cur.start}..${cur.end})`);
        err.status = 400;
        throw err;
      }
    }
  }
}

async function assertDevicesOwnedByUser({ userId, deviceIds }) {
  if (!userId) throw new Error("Missing userId");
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

export async function listMyAutomations(req, res) {
  const ownerId = req.userId;
  const items = await Automation.find({ ownerId }).sort({ priority: -1, createdAt: -1 });
  res.status(200).json({ ok: true, items: items.map(serializeAutomation) });
}

export async function createAutomation(req, res) {
  const ownerId = req.userId;
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name) return res.status(400).json({ ok: false, message: "name is required" });

  const enabled = req.body?.enabled !== false;
  const priority = normalizePriority(req.body?.priority);
  if (priority == null) {
    return res.status(400).json({ ok: false, message: "priority must be 1..3" });
  }

  const conditionsRaw = Array.isArray(req.body?.conditions) ? req.body.conditions : [];
  const stepsRaw = Array.isArray(req.body?.steps) ? req.body.steps : [];

  const conditions = conditionsRaw.map(normalizeCondition).filter(Boolean);
  const steps = stepsRaw.map(normalizeStep).filter(Boolean);

  if (conditions.length === 0) {
    return res.status(400).json({ ok: false, message: "conditions must have at least 1 condition" });
  }
  if (steps.length === 0) {
    return res.status(400).json({ ok: false, message: "steps must have at least 1 step" });
  }

  try {
    assertNoOverlappingSteps(steps);
  } catch (e) {
    return res.status(e.status || 400).json({ ok: false, message: e.message || "invalid steps" });
  }

  await assertDevicesOwnedByUser({
    userId: ownerId,
    deviceIds: [
      ...conditions.map((c) => c.deviceId),
      ...steps.filter((s) => (s?.kind || "control") === "control").map((s) => s.deviceId),
    ],
  });

  const item = await Automation.create({
    ownerId,
    name,
    enabled,
    priority,
    conditions,
    steps,
    // New runtime semantics ignore mid-run condition changes.
    // Keep repeatMode for backward compat (while_true = rerun after completion if still true).
    repeatMode: typeof req.body?.repeatMode === "string" && ["once", "while_true", "infinite"].includes(req.body.repeatMode)
      ? req.body.repeatMode
      : undefined,
  });

  res.status(201).json({ ok: true, item: serializeAutomation(item) });
}

export async function updateAutomation(req, res) {
  const ownerId = req.userId;
  const id = req.params?.id;
  if (!mongoose.Types.ObjectId.isValid(String(id))) {
    return res.status(400).json({ ok: false, message: "invalid id" });
  }

  const existing = await Automation.findOne({ _id: id, ownerId });
  if (!existing) return res.status(404).json({ ok: false, message: "not found" });

  const patch = {};
  if (typeof req.body?.name === "string") patch.name = req.body.name.trim();
  if (typeof req.body?.enabled === "boolean") patch.enabled = req.body.enabled;
  if (req.body?.priority != null) {
    const priority = normalizePriority(req.body.priority);
    if (priority == null) return res.status(400).json({ ok: false, message: "priority must be 1..3" });
    patch.priority = priority;
  }
  if (typeof req.body?.repeatMode === "string" && ["once", "while_true", "infinite"].includes(req.body.repeatMode)) {
    patch.repeatMode = req.body.repeatMode;
  }

  if (req.body?.conditions != null) {
    const conditionsRaw = Array.isArray(req.body.conditions) ? req.body.conditions : [];
    const conditions = conditionsRaw.map(normalizeCondition).filter(Boolean);
    if (conditions.length === 0) return res.status(400).json({ ok: false, message: "conditions must have at least 1" });
    patch.conditions = conditions;
  }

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

  if (patch.conditions || patch.steps) {
    const deviceIds = [];
    const conditions = patch.conditions || existing.conditions || [];
    const steps = patch.steps || existing.steps || [];
    deviceIds.push(
      ...conditions.map((c) => c.deviceId),
      ...steps.filter((s) => (s?.kind || "control") === "control").map((s) => s.deviceId)
    );
    await assertDevicesOwnedByUser({ userId: ownerId, deviceIds });
  }

  const item = await Automation.findOneAndUpdate({ _id: id, ownerId }, { $set: patch }, { new: true });
  res.status(200).json({ ok: true, item: serializeAutomation(item) });
}

export async function deleteAutomation(req, res) {
  const ownerId = req.userId;
  const id = req.params?.id;
  await Automation.deleteOne({ _id: id, ownerId });
  res.status(200).json({ ok: true });
}
