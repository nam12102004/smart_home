import mongoose from "mongoose";
import Device from "../models/Device.js";
import DeviceStatus from "../models/DeviceStatus.js";
import AutomationEvent from "../models/AutomationEvent.js";

function toNum(val) {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "boolean") return val ? 1 : 0;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function normalizeMap(m) {
  if (!m) return {};
  if (m instanceof Map) return Object.fromEntries(m.entries());
  if (typeof m === "object") return m;
  return {};
}

export async function deviceSeries(req, res) {
  try {
    const ownerId = req.userId;
    const { id } = req.params;

    if (!mongoose.isValidObjectId(ownerId)) {
      return res.status(400).json({ ok: false, error: "INVALID_USER" });
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ ok: false, error: "INVALID_DEVICE" });
    }

    const device = await Device.findOne({ _id: id, ownerId }).select({ _id: 1 });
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

    // key -> array
    const series = {};

    for (const doc of docs) {
      const t = new Date(doc.ts).getTime();
      const idx = Math.floor((t - startMs) / intervalMs);
      if (idx < 0 || idx >= points) continue;

      const status = normalizeMap(doc.status);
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

export async function automationHistorySummary(req, res) {
  try {
    const ownerId = req.userId;
    if (!mongoose.isValidObjectId(ownerId)) {
      return res.status(400).json({ ok: false, error: "INVALID_USER" });
    }

    const kind = req.query?.kind === "schedule" ? "schedule" : "automation";

    const items = await AutomationEvent.aggregate([
      { $match: { ownerId: new mongoose.Types.ObjectId(ownerId), kind } },
      {
        $group: {
          _id: "$refId",
          name: { $first: "$name" },
          lastTs: { $max: "$ts" },
          count: { $sum: 1 },
        },
      },
      { $sort: { lastTs: -1 } },
      { $limit: 200 },
    ]);

    return res.status(200).json({
      ok: true,
      kind,
      items: items.map((x) => ({
        id: String(x._id),
        name: x.name,
        lastTs: x.lastTs,
        count: x.count,
      })),
    });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function automationHistoryEvents(req, res) {
  try {
    const ownerId = req.userId;
    const { id } = req.params; // refId
    if (!mongoose.isValidObjectId(ownerId)) {
      return res.status(400).json({ ok: false, error: "INVALID_USER" });
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ ok: false, error: "INVALID_ID" });
    }

    const kind = req.query?.kind === "schedule" ? "schedule" : "automation";

    const events = await AutomationEvent.find({ ownerId, kind, refId: id })
      .sort({ ts: -1 })
      .limit(500)
      .lean();

    return res.status(200).json({
      ok: true,
      kind,
      id,
      name: events[0]?.name || null,
      events: events.map((e) => e.ts),
    });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}
