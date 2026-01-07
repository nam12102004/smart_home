import mongoose from "mongoose";
import User from "../models/User.js";

export default async function requireAdmin(req, res, next) {
  const userId = req.userId;
  if (!mongoose.isValidObjectId(userId)) {
    return res.status(401).json({ ok: false, error: "INVALID_USER" });
  }

  const user = await User.findById(userId).select({ role: 1, isActive: 1 });
  if (!user || user.isActive === false) {
    return res.status(401).json({ ok: false, error: "UNAUTHORIZED" });
  }
  if (user.role !== "admin") {
    return res.status(403).json({ ok: false, error: "FORBIDDEN" });
  }

  next();
}
