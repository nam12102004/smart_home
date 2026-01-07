import bcrypt from "bcryptjs";
import User from "../models/User.js";

export async function ensureAdminUser() {
  const email = (process.env.ADMIN_EMAIL || "admin@gmail.com").toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "admin123";

  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== "admin") {
      existing.role = "admin";
      await existing.save();
    }
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await User.create({
    email,
    passwordHash,
    displayName: "Admin",
    role: "admin",
    isActive: true,
  });

  console.log(`[ADMIN] Seeded admin user: ${email} (password from ADMIN_PASSWORD or default)`);
}
