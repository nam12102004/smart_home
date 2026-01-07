import mongoose from "mongoose";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import User from "../models/User.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, "..", ".env") });

const email = "admin@gmail.com";
const password = "123";

const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/projectIII";

async function main() {
  await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
  });

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await User.findOne({ email: email.toLowerCase() });
  if (user) {
    user.role = "admin";
    user.isActive = true;
    user.passwordHash = passwordHash;
    user.displayName = user.displayName || "Admin";
    await user.save();
    console.log(`[ADMIN] Updated admin user: ${email} / ${password}`);
  } else {
    await User.create({
      email: email.toLowerCase(),
      passwordHash,
      displayName: "Admin",
      role: "admin",
      isActive: true,
    });
    console.log(`[ADMIN] Created admin user: ${email} / ${password}`);
  }

  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
