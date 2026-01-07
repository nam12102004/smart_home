import mongoose from "mongoose";
import Device from "../models/Device.js";
import Room from "../models/Room.js";

function serializeRoom(room) {
  return {
    id: String(room._id),
    name: room.name,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };
}

export async function listMyRooms(req, res) {
  try {
    const ownerId = req.userId;
    if (!mongoose.isValidObjectId(ownerId)) {
      return res.status(400).json({ ok: false, error: "INVALID_USER" });
    }

    const rooms = await Room.find({ ownerId }).sort({ createdAt: -1 }).lean();
    return res.status(200).json({ ok: true, rooms: rooms.map(serializeRoom) });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function createRoom(req, res) {
  try {
    const ownerId = req.userId;
    const { name } = req.body || {};

    if (!mongoose.isValidObjectId(ownerId)) {
      return res.status(400).json({ ok: false, error: "INVALID_USER" });
    }

    if (typeof name !== "string" || name.trim().length === 0) {
      return res.status(400).json({ ok: false, error: "INVALID_NAME" });
    }

    const room = await Room.create({ ownerId, name: name.trim() });
    return res.status(201).json({ ok: true, room: serializeRoom(room) });
  } catch (err) {
    // unique constraint
    if (err?.code === 11000) {
      return res.status(409).json({ ok: false, error: "ROOM_EXISTS" });
    }
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function deleteRoom(req, res) {
  try {
    const ownerId = req.userId;
    const { id } = req.params;

    if (!mongoose.isValidObjectId(ownerId)) {
      return res.status(400).json({ ok: false, error: "INVALID_USER" });
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ ok: false, error: "INVALID_ROOM" });
    }

    const room = await Room.findOne({ _id: id, ownerId });
    if (!room) return res.status(404).json({ ok: false, error: "NOT_FOUND" });

    await Device.updateMany({ ownerId, roomId: id }, { $unset: { roomId: 1 } });
    await Room.deleteOne({ _id: id, ownerId });

    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function addDeviceToRoom(req, res) {
  try {
    const ownerId = req.userId;
    const { id } = req.params; // roomId
    const { deviceId } = req.body || {};

    if (!mongoose.isValidObjectId(ownerId)) {
      return res.status(400).json({ ok: false, error: "INVALID_USER" });
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ ok: false, error: "INVALID_ROOM" });
    }
    if (!mongoose.isValidObjectId(deviceId)) {
      return res.status(400).json({ ok: false, error: "INVALID_DEVICE" });
    }

    const room = await Room.findOne({ _id: id, ownerId }).lean();
    if (!room) return res.status(404).json({ ok: false, error: "NOT_FOUND" });

    const device = await Device.findOne({ _id: deviceId, ownerId });
    if (!device) return res.status(404).json({ ok: false, error: "DEVICE_NOT_FOUND" });

    device.roomId = id;
    await device.save();

    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function removeDeviceFromRoom(req, res) {
  try {
    const ownerId = req.userId;
    const { id, deviceId } = req.params; // roomId, deviceId

    if (!mongoose.isValidObjectId(ownerId)) {
      return res.status(400).json({ ok: false, error: "INVALID_USER" });
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ ok: false, error: "INVALID_ROOM" });
    }
    if (!mongoose.isValidObjectId(deviceId)) {
      return res.status(400).json({ ok: false, error: "INVALID_DEVICE" });
    }

    const room = await Room.findOne({ _id: id, ownerId }).lean();
    if (!room) return res.status(404).json({ ok: false, error: "NOT_FOUND" });

    await Device.updateOne({ _id: deviceId, ownerId, roomId: id }, { $unset: { roomId: 1 } });

    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}
