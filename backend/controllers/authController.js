import bcrypt from "bcryptjs";
import User from "../models/User.js";

function validateEmail(email) {
  return typeof email === "string" && /\S+@\S+\.\S+/.test(email);
}

function validatePassword(password) {
  return typeof password === "string" && password.length >= 6;
}

export async function register(req, res) {
  try {
    const { email, password, displayName } = req.body || {};

    if (!validateEmail(email)) {
      return res.status(400).json({ ok: false, error: "INVALID_EMAIL" });
    }
    if (!validatePassword(password)) {
      return res.status(400).json({ ok: false, error: "INVALID_PASSWORD" });
    }

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return res.status(409).json({ ok: false, error: "EMAIL_ALREADY_EXISTS" });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      email,
      passwordHash,
      displayName: typeof displayName === "string" ? displayName : undefined,
    });

    return res.status(201).json({
      ok: true,
      user: { id: String(user._id), email: user.email },
    });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}

export async function login(req, res) {
  try {
    const { email, password } = req.body || {};

    if (typeof email !== "string" || typeof password !== "string") {
      return res.status(400).json({ ok: false, error: "INVALID_INPUT" });
    }

    const user = await User.findOne({ email });
    if (!user || !user.passwordHash) {
      return res.status(401).json({ ok: false, error: "INVALID_CREDENTIALS" });
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      return res.status(401).json({ ok: false, error: "INVALID_CREDENTIALS" });
    }

    user.lastLoginAt = new Date();
    await user.save();

    return res.status(200).json({
      ok: true,
      user: {
        id: String(user._id),
        email: user.email,
        role: user.role,
        displayName: user.displayName || null,
      },
    });
  } catch {
    return res.status(500).json({ ok: false, error: "SERVER_ERROR" });
  }
}
