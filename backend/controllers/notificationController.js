import mongoose from "mongoose";
import UserNotification from "../models/UserNotification.js";

function serializeNotification(n) {
  return {
    id: String(n._id),
    title: n.title || "",
    body: n.body || "",
    automationId: n.automationId ? String(n.automationId) : null,
    createdAt: n.createdAt,
    readAt: n.readAt,
  };
}

export async function listUnreadNotifications(req, res) {
  const ownerId = req.userId;
  const limitRaw = Number(req.query?.limit ?? 50);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 200) : 50;

  const items = await UserNotification.find({ ownerId, readAt: null })
    .sort({ createdAt: -1 })
    .limit(limit);

  res.status(200).json({ ok: true, items: items.map(serializeNotification) });
}

export async function markNotificationRead(req, res) {
  const ownerId = req.userId;
  const id = req.params?.id;
  if (!mongoose.Types.ObjectId.isValid(String(id))) {
    return res.status(400).json({ ok: false, error: "INVALID_ID" });
  }

  const item = await UserNotification.findOneAndUpdate(
    { _id: id, ownerId },
    { $set: { readAt: new Date() } },
    { new: true }
  );

  if (!item) return res.status(404).json({ ok: false, error: "NOT_FOUND" });
  res.status(200).json({ ok: true, item: serializeNotification(item) });
}
